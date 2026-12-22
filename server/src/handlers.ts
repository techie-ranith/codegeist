/**
 * Resolver logic, independent of Forge so it can be tested end to end against a
 * fake KV, Jira and Confluence. `index.ts` wires the real clients in.
 *
 * Every write follows the same path:
 *   resolve the actor → require the capability → load the tenant workspace →
 *   run the SAME mutation the browser ran optimistically (shared/services) →
 *   persist only the collections that changed → return them as the patch.
 * The client applies that patch over its optimistic state, so what it ends up
 * showing is exactly what was stored.
 */
import { resolveActor, requireCapability, setRole, type Actor, type RoleAssignments } from './auth'
import { loadConfig, saveConfig, validateConfigPatch, type AppConfig } from './config'
import { loadEngine } from './engine'
import { badRequest, notConfigured, toEnvelopeError } from './errors'
import type { ConfluenceClient } from './product/confluence'
import type { JiraClient } from './product/jira'
import type { DecisionMeta } from './product/mapDecision'
import { renderReportStorage } from './product/reportStorage'
import type { Org } from './shared/data/org'
import type { DataSource, Persona, Relationship, Rules } from './shared/data/types'
import { answerPrompt, explainSimulation, type AskAnswer, type AskFocus } from './shared/services/explain'
import {
  PROFILE_FIELD_LABEL,
  describeNode,
  interventionsNow,
  mutations,
  personName,
  reportView,
  briefNow,
  type EditableProfileField,
  type JiraDraft,
} from './shared/services/index'
import { getState, type CreatedJiraIssue, type WorkspaceState } from './shared/services/store.core'
import { isPersona, type CapabilityKey } from './shared/state/personas'
import { K, SEED_VERSION, assertKeyPart } from './storage/keys'
import type { KV } from './storage/kv'
import { DERIVED_IN_LIVE, patchOf, rememberName, saveWorkspace } from './storage/repo'
import { seedWorkspace, type SeedMarker } from './storage/seed'
import { clearLiveCache, loadTenant, type Tenant } from './tenant'

export type Deps = {
  kv: KV
  jira: () => JiraClient
  confluence: () => ConfluenceClient
  now: () => Date
  log: (msg: string, e?: unknown) => void
}

/** What Forge tells a resolver about the call. */
export type Ctx = { accountId?: string; siteUrl?: string; cloudId?: string }

export type SavedScenario = { id: string; name: string; targetId: string; days: number; includeAi: boolean; savedAt: string }

export type AppContextPayload = {
  siteUrl: string
  cloudId: string | null
  accountId: string
  displayName: string
  role: Actor['role']
  roleSource: Actor['roleSource']
  admin: boolean
  capabilities: CapabilityKey[]
  mode: AppConfig['mode']
  clock: AppConfig['clock']
  seedVersion: number
  live: Tenant['live'] | null
  /** Live mode is on but its read failed: the app is showing demo data, and this says why. */
  liveError: string | null
  /** Where "Publish to Confluence" goes, so the approval dialog can show it. Empty = not configured. */
  reportSpaceKey: string
  reportUnderParent: boolean
}

/** One line of Admin → Connections → "Test connections". */
export type ConnectionCheck = {
  id: 'projects' | 'issues' | 'decisionSpaces' | 'decisionPages' | 'reportSpace' | 'defaultProject'
  label: string
  /** `ok` works · `warn` works but something is missing · `error` blocks live mode · `skip` optional and not set. */
  status: 'ok' | 'warn' | 'error' | 'skip'
  detail: string
}

export type SnapshotPayload = {
  generatedAt: string
  org: Org
  state: WorkspaceState
  scenarios: SavedScenario[]
  directory: Record<string, string>
}

type Patch = { patch: Partial<WorkspaceState> }

// ── payload guards ─────────────────────────────────────────────────────────

const obj = (p: unknown): Record<string, unknown> => {
  if (!p || typeof p !== 'object' || Array.isArray(p)) throw badRequest('Expected an object payload.')
  return p as Record<string, unknown>
}
const str = (v: unknown, field: string, max = 500): string => {
  if (typeof v !== 'string' || !v.trim()) throw badRequest(`${field} is required.`)
  if (v.length > max) throw badRequest(`${field} is too long (max ${max} characters).`)
  return v
}

/** The previous answer's subject, passed back by the client. Optional, and only well-typed fields are kept; answerPrompt drops ids it doesn't know. */
function parseFocus(v: unknown): AskFocus | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
  const f = v as Record<string, unknown>
  const id = (x: unknown) => (typeof x === 'string' && x.length <= 80 ? x : undefined)
  return {
    targetId: id(f.targetId),
    personId: id(f.personId),
    days: Number.isInteger(f.days) ? (f.days as number) : undefined,
  }
}

const RELATIONSHIP_KINDS: Relationship['kind'][] = ['drives', 'blocks', 'delivers', 'contributes', 'owns', 'depends']

function parseDraft(v: unknown): JiraDraft {
  const d = obj(v)
  const issueType = d.issueType
  if (issueType !== 'Task' && issueType !== 'Story' && issueType !== 'Epic') throw badRequest('Issue type must be Task, Story or Epic.')
  const links = Array.isArray(d.links) ? d.links : []
  const labels = Array.isArray(d.labels) ? d.labels : []
  return {
    project: str(d.project, 'Project', 20).toUpperCase(),
    issueType,
    summary: str(d.summary, 'Summary', 255),
    assigneeId: typeof d.assigneeId === 'string' ? d.assigneeId : '',
    links: links.slice(0, 10).map((l) => {
      const link = obj(l)
      return { type: str(link.type, 'Link type', 50), key: str(link.key, 'Linked issue', 50) }
    }),
    // Jira labels can't contain spaces.
    labels: labels.slice(0, 10).map((l) => str(l, 'Label', 100).replace(/\s+/g, '-')),
  }
}

function parseScenario(v: unknown, now: Date): SavedScenario {
  const s = obj(v)
  const days = Math.round(Number(s.days))
  if (!Number.isFinite(days) || days < 0 || days > 3650) throw badRequest('Scenario days must be between 0 and 3650.')
  const id = str(s.id, 'Scenario id', 60)
  assertKeyPart(id, 'scenario id')
  return {
    id,
    name: str(s.name, 'Scenario name', 120),
    targetId: str(s.targetId, 'Target', 120),
    days,
    includeAi: Boolean(s.includeAi),
    savedAt: typeof s.savedAt === 'string' ? s.savedAt.slice(0, 10) : now.toISOString().slice(0, 10),
  }
}

/** Jira accountIds look like `557058:…` or a 24-hex id; fixture ids (`leo`, `nina`) don't. */
const isAccountId = (id: string) => /^[0-9a-f]{24}$|^\d+:[0-9a-f-]{20,}$/i.test(id)

// ── handlers ───────────────────────────────────────────────────────────────

export function createHandlers(deps: Deps) {
  const { kv } = deps

  type Session = { config: AppConfig; actor: Actor; tenant: Tenant; site: string }

  /** Forge passes the site URL in the call context; ask Jira if it ever doesn't. */
  async function siteOf(ctx: Ctx): Promise<string> {
    if (ctx.siteUrl) return ctx.siteUrl.replace(/\/$/, '')
    return (await deps.jira().baseUrl().catch(() => '')).replace(/\/$/, '')
  }

  async function session(ctx: Ctx, opts: { fresh?: boolean } = {}): Promise<Session> {
    const [config, site] = await Promise.all([loadConfig(kv), siteOf(ctx)])
    const actor = await resolveActor(ctx.accountId, { kv, jira: deps.jira(), config, log: deps.log })
    const tenant = await loadTenant(deps, {
      config,
      siteUrl: site || undefined,
      actorId: actor.accountId,
      fresh: opts.fresh,
      // A failed live read must not lock everyone out, the admin who can fix it included.
      onLiveError: (e) => deps.log('live read failed; showing demo data', e),
    })
    loadEngine({
      state: tenant.state,
      org: tenant.org,
      actor: { id: actor.accountId, name: actor.name },
      siteUrl: site || undefined,
      directory: { ...tenant.directory, [actor.accountId]: actor.name },
    })
    return { config, actor, tenant, site }
  }

  /** The write path every mutation shares. */
  async function write<T extends object>(ctx: Ctx, cap: CapabilityKey, mutate: (s: Session) => Promise<T> | T): Promise<T & Patch> {
    const s = await session(ctx)
    requireCapability(s.actor, cap)
    // The workspace on screen is demo data standing in for the live site; a change
    // made to it would be saved against the wrong data.
    if (s.tenant.liveError) {
      throw notConfigured(`Changes are paused because live data couldn't be read: ${s.tenant.liveError}`)
    }
    const before = getState()
    const result = await mutate(s)
    const after = getState()
    const changed = await saveWorkspace(kv, before, after, { skip: s.config.mode === 'live' ? DERIVED_IN_LIVE : [] })
    await rememberName(kv, s.actor.accountId, s.actor.name)
    return { ...result, patch: patchOf(after, changed) }
  }

  function contextPayload(ctx: Ctx, s: Session): AppContextPayload {
    return {
      siteUrl: s.site,
      cloudId: ctx.cloudId ?? null,
      accountId: s.actor.accountId,
      displayName: s.actor.name,
      role: s.actor.role,
      roleSource: s.actor.roleSource,
      admin: s.actor.admin,
      capabilities: s.actor.capabilities,
      mode: s.config.mode,
      clock: s.config.clock,
      seedVersion: SEED_VERSION,
      live: s.tenant.live ?? null,
      liveError: s.tenant.liveError ?? null,
      reportSpaceKey: s.config.reportSpaceKey,
      reportUnderParent: Boolean(s.config.reportParentPageId),
    }
  }

  async function snapshotPayload(s: Session): Promise<SnapshotPayload> {
    return {
      generatedAt: deps.now().toISOString(),
      org: s.tenant.org,
      state: getState(),
      scenarios: (await kv.get<SavedScenario[]>(K.scenarios(s.actor.accountId))) ?? [],
      directory: { ...s.tenant.directory, [s.actor.accountId]: s.actor.name },
    }
  }

  return {
    health: async () => ({ ok: true, at: deps.now().toISOString(), seedVersion: SEED_VERSION }),

    /** Everything the UI needs to start, in one invocation (each iframe mount pays this once). */
    boot: async (p: unknown, ctx: Ctx) => {
      const fresh = Boolean(p && typeof p === 'object' && (p as Record<string, unknown>).fresh)
      const s = await session(ctx, { fresh })
      return { context: contextPayload(ctx, s), snapshot: await snapshotPayload(s) }
    },

    'context.get': async (_p: unknown, ctx: Ctx) => contextPayload(ctx, await session(ctx)),

    'snapshot.get': async (p: unknown, ctx: Ctx) => {
      const fresh = Boolean(p && typeof p === 'object' && (p as Record<string, unknown>).fresh)
      return snapshotPayload(await session(ctx, { fresh }))
    },

    // ── workspace writes ──────────────────────────────────────────────────

    'relationships.accept': (p: unknown, ctx: Ctx) =>
      write(ctx, 'relationships.review', () => {
        mutations.acceptRelationship(str(obj(p).id, 'Relationship id', 100))
        return {}
      }),

    'relationships.reject': (p: unknown, ctx: Ctx) =>
      write(ctx, 'relationships.review', () => {
        mutations.rejectRelationship(str(obj(p).id, 'Relationship id', 100))
        return {}
      }),

    'relationships.edit': (p: unknown, ctx: Ctx) =>
      write(ctx, 'relationships.review', () => {
        const body = obj(p)
        const patch = obj(body.patch)
        const kind = patch.kind as Relationship['kind']
        if (!RELATIONSHIP_KINDS.includes(kind)) throw badRequest(`Kind must be one of ${RELATIONSHIP_KINDS.join(', ')}.`)
        mutations.editRelationship(str(body.id, 'Relationship id', 100), { label: str(patch.label, 'Label', 200).trim(), kind })
        return {}
      }),

    'financials.update': (p: unknown, ctx: Ctx) =>
      write(ctx, 'financials.edit', () => {
        const body = obj(p)
        const field = body.field as EditableProfileField
        if (!(field in PROFILE_FIELD_LABEL)) throw badRequest(`“${String(field)}” is not an editable financial input.`)
        if (typeof body.value !== 'number' && typeof body.value !== 'string') throw badRequest('Value is required.')
        mutations.updateFinancialInput(str(body.id, 'Profile id', 100), field, body.value)
        return {}
      }),

    'decisions.setValue': (p: unknown, ctx: Ctx) =>
      write(ctx, 'financials.edit', async (s) => {
        const body = obj(p)
        const id = str(body.id, 'Decision id', 120)
        if (typeof body.valuePerDay !== 'number' || !Number.isFinite(body.valuePerDay) || body.valuePerDay < 0) {
          throw badRequest('Value per day must be a number of dollars, 0 or more.')
        }
        const basis = body.valueBasis === undefined ? undefined : str(body.valueBasis, 'Value basis', 300)
        mutations.updateDecisionValue(id, body.valuePerDay, basis)
        // Live decisions are re-read from Confluence on every pull, so the value lives
        // in app storage next to them, and every user's cached pull is dropped.
        if (s.config.mode === 'live') {
          const d = getState().decisions.find((x) => x.id === id)!
          const meta = (await kv.get<Record<string, DecisionMeta>>(K.decisionMeta)) ?? {}
          meta[id] = { ...meta[id], valuePerDay: d.valuePerDay, valueBasis: d.valueBasis, changeLog: d.changeLog }
          await kv.set(K.decisionMeta, meta)
          await clearLiveCache(kv)
        }
        return {}
      }),

    'rules.update': (p: unknown, ctx: Ctx) =>
      write(ctx, 'rules.edit', () => {
        mutations.updateRules(obj(obj(p).patch) as Partial<Rules>)
        return {}
      }),

    'reports.create': (p: unknown, ctx: Ctx) =>
      write(ctx, 'simulator.run', () => {
        const body = obj(p)
        return {
          report: mutations.createReport({
            title: str(body.title, 'Title', 200),
            targetId: str(body.targetId, 'Target', 120),
            delayDays: Number(body.delayDays),
            kind: body.kind === 'brief' ? 'brief' : undefined,
          }),
        }
      }),

    'reports.publish': (p: unknown, ctx: Ctx) =>
      write(ctx, 'reports.publish', async (s) => {
        const id = str(obj(p).id, 'Report id', 100)
        const report = getState().reports.find((r) => r.id === id)
        if (!report) throw badRequest(`Report “${id}” doesn't exist.`)
        if (!s.config.reportSpaceKey) {
          throw notConfigured('Choose a Confluence space for published reports in Admin → Connections first.')
        }
        const confluence = deps.confluence()
        const spaceId = await confluence.spaceId(s.config.reportSpaceKey)
        if (!spaceId) throw notConfigured(`Confluence space “${s.config.reportSpaceKey}” doesn't exist, or you can't see it.`)

        // Numbers come from the same engine the screen uses, computed now and frozen.
        // Re-simulated now (ignoring any earlier snapshot), then frozen by recordPublished.
        const view = reportView({ ...report, snapshot: undefined })
        const storage = renderReportStorage({
          title: report.title,
          summary: report.summary,
          targetLabel: view.target?.label ?? report.targetId,
          delayDays: report.delayDays,
          authorName: s.actor.name,
          createdAt: s.tenant.org.today,
          result: view.result,
          explanation: explainSimulation(view.result),
          interventions: interventionsNow(report.targetId, report.delayDays),
          brief: report.kind === 'brief' ? briefNow() : undefined,
          labelFor: (nodeId) => describeNode(nodeId)?.label ?? nodeId,
        })
        const page = await confluence.createPage({
          spaceId,
          ...(s.config.reportParentPageId ? { parentId: s.config.reportParentPageId } : {}),
          title: report.title,
          storage,
        })
        await confluence.addLabels(page.id, ['impactmesh']).catch((e) => deps.log('labelling failed', e))
        mutations.recordPublished(id, { url: page.url, pageId: page.id })
        return { url: page.url, pageId: page.id }
      }),

    'jira.createIssue': (p: unknown, ctx: Ctx) =>
      write(ctx, 'jira.write', async (s): Promise<{ created: CreatedJiraIssue; linksSkipped: string[]; notes: string[] }> => {
        const draft = parseDraft(obj(p).draft)
        const jira = deps.jira()
        const notes: string[] = []

        // The intervention drafts name the demo's project (SALE). On a real
        // site those may not exist, so fall back to the configured default project.
        let project = draft.project
        if (!(await jira.projectExists(project))) {
          const fallback = s.config.defaultProjectKey
          if (!fallback || !(await jira.projectExists(fallback))) {
            throw notConfigured(
              `Jira project ${project} doesn't exist on this site. Set a default project for approved interventions in Admin → Connections.`,
            )
          }
          notes.push(`Created in ${fallback} because ${project} doesn't exist on this site.`)
          project = fallback
        }

        const types = await jira.issueTypes(project)
        const type =
          types.find((t) => !t.subtask && t.name.toLowerCase() === draft.issueType.toLowerCase()) ??
          types.find((t) => !t.subtask && t.name === 'Task') ??
          types.find((t) => !t.subtask)
        if (!type) throw badRequest(`Project ${project} has no issue type ImpactMesh can create.`)
        if (type.name !== draft.issueType) notes.push(`Created as ${type.name}; ${project} has no ${draft.issueType} type.`)

        // Drafts suggest demo people by fixture id; only real accountIds can be assigned.
        const assign = draft.assigneeId && isAccountId(draft.assigneeId)
        const suggested = !assign && draft.assigneeId ? describeAssignee(draft.assigneeId) : null
        if (suggested) notes.push(`Not assigned automatically — the draft suggested ${suggested}.`)

        const description = {
          type: 'doc',
          version: 1,
          content: [
            paragraph(`Created by ImpactMesh after ${s.actor.name} approved this intervention.`),
            ...(suggested ? [paragraph(`Suggested assignee: ${suggested}.`)] : []),
          ],
        }
        const created = await jira.createIssue({
          project: { key: project },
          issuetype: { id: type.id },
          summary: draft.summary,
          labels: draft.labels,
          description,
          ...(assign ? { assignee: { accountId: draft.assigneeId } } : {}),
        })

        // Links are best-effort: the demo drafts reference demo keys that may not exist here.
        const linksSkipped: string[] = []
        if (draft.links.length) {
          const relates = (await jira.linkTypes()).find(
            (t) => /^relates$/i.test(t.name) || /relates to/i.test(t.outward) || /relates to/i.test(t.inward),
          )
          for (const link of draft.links) {
            try {
              if (!relates) throw new Error('no "relates" link type')
              await jira.createLink(relates.name, created.key, link.key)
            } catch (e) {
              deps.log(`link ${created.key} → ${link.key} skipped`, e)
              linksSkipped.push(link.key)
            }
          }
          if (linksSkipped.length) notes.push(`Couldn't link ${linksSkipped.join(', ')} — not found on this site.`)
        }

        const url = `${s.site}/browse/${created.key}`
        return { created: mutations.recordCreatedIssue({ ...draft, project }, created.key, url), linksSkipped, notes }
      }),

    // ── per-user scenarios ────────────────────────────────────────────────

    'scenarios.save': async (p: unknown, ctx: Ctx) => {
      const s = await session(ctx)
      requireCapability(s.actor, 'simulator.run')
      const scenario = parseScenario(obj(p).scenario, deps.now())
      const key = K.scenarios(s.actor.accountId)
      const list = ((await kv.get<SavedScenario[]>(key)) ?? []).filter((x) => x.id !== scenario.id)
      const next = [scenario, ...list].slice(0, 50)
      await kv.set(key, next)
      return next
    },

    'scenarios.delete': async (p: unknown, ctx: Ctx) => {
      const s = await session(ctx)
      const id = str(obj(p).id, 'Scenario id', 60)
      const key = K.scenarios(s.actor.accountId)
      const next = ((await kv.get<SavedScenario[]>(key)) ?? []).filter((x) => x.id !== id)
      await kv.set(key, next)
      return next
    },

    // ── reads with real data ──────────────────────────────────────────────

    ask: async (p: unknown, ctx: Ctx): Promise<AskAnswer> => {
      const s = await session(ctx)
      requireCapability(s.actor, 'simulator.run')
      const payload = obj(p)
      return answerPrompt(str(payload.prompt, 'Question', 500), parseFocus(payload.focus))
    },

    'sources.get': async (_p: unknown, ctx: Ctx): Promise<DataSource[]> => {
      const s = await session(ctx)
      const seed = await kv.get<SeedMarker>(K.seed)
      const live = s.config.mode === 'live' && !s.tenant.liveError
      const lastSync = (live ? s.tenant.live?.at : seed?.seededAt) ?? deps.now().toISOString()
      return [
        {
          id: 'jira',
          name: 'Jira',
          status: 'connected',
          lastSync,
          itemsSynced: getState().issues.length,
          scopes: ['read:jira-work', 'write:jira-work', 'read:jira-user'],
          description: live
            ? `Issues, status history and “blocks” links from ${s.config.projectKeys.join(', ')}, read as you.`
            : 'Demo mode: showing the seeded ImpactMesh workspace. Approved interventions are still created in your real Jira.',
        },
        {
          id: 'confluence',
          name: 'Confluence',
          status: 'connected',
          lastSync,
          itemsSynced: getState().decisions.length,
          scopes: ['read:confluence-content.all', 'read:confluence-space.summary', 'search:confluence', 'write:confluence-content'],
          description:
            live && s.config.decisionSpaceKeys.length
              ? `Decision records labelled ${s.config.decisionLabels.join(' / ')} in ${s.config.decisionSpaceKeys.join(', ')}. Reports publish to ${s.config.reportSpaceKey || 'a space you choose'}.`
              : `Reports publish to ${s.config.reportSpaceKey ? `the ${s.config.reportSpaceKey} space` : 'a space set in Connections'}. Decisions come from demo data.`,
        },
        {
          id: 'storage',
          name: 'App storage',
          status: 'connected',
          lastSync,
          itemsSynced: getState().relationships.length + getState().profiles.length + getState().reports.length,
          scopes: ['storage:app'],
          description: 'Relationships, financial inputs and their audit trail, rules, reports — everything Atlassian has no field for.',
        },
        {
          id: 'rovo',
          name: 'Rovo agent',
          status: 'connected',
          lastSync,
          itemsSynced: 7,
          scopes: [],
          description: '“ImpactMesh Impact Analyst” in Rovo chat, where Rovo is enabled. Its actions use this engine; it never produces numbers.',
        },
        ...(['Atlassian Goals', 'Teams', 'Teamwork Graph'] as const).map<DataSource>((name) => ({
          id: name.toLowerCase().replace(/\s+/g, '-'),
          name,
          status: 'planned',
          lastSync: '',
          itemsSynced: 0,
          scopes: [],
          description: 'Not connected: this API isn’t available to Forge apps yet. Shown so the roadmap is honest.',
        })),
      ]
    },

    // ── admin ─────────────────────────────────────────────────────────────

    'admin.seed': async (p: unknown, ctx: Ctx) => {
      const s = await session(ctx)
      requireCapability(s.actor, 'admin')
      const force = Boolean(p && typeof p === 'object' && (p as Record<string, unknown>).force)
      const seeded = await seedWorkspace(kv, { siteUrl: s.site || undefined, force, by: s.actor.accountId, now: deps.now() })
      await clearLiveCache(kv)
      return { seeded }
    },

    'admin.getConfig': async (_p: unknown, ctx: Ctx) => {
      const s = await session(ctx)
      requireCapability(s.actor, 'admin')
      return s.config
    },

    'admin.setConfig': async (p: unknown, ctx: Ctx) => {
      const s = await session(ctx)
      requireCapability(s.actor, 'admin')
      const patch = validateConfigPatch(obj(p).patch)
      // The frozen clock exists only to keep the demo's figures exact; live data
      // needs today's date. Switching mode moves the clock with it unless the
      // same update sets the clock explicitly.
      if (patch.mode && !patch.clock) patch.clock = patch.mode === 'live' ? 'live' : 'frozen'
      const merged = { ...s.config, ...patch }
      if (merged.mode === 'live' && !merged.projectKeys.length) {
        throw badRequest('Add at least one Jira project before turning on live mode.')
      }
      const next = await saveConfig(kv, patch)
      await clearLiveCache(kv)
      return next
    },

    /**
     * Tests the connection settings as the calling admin, without saving them:
     * `patch` holds the form's unsaved values, laid over the stored config.
     */
    'admin.checkConnections': async (p: unknown, ctx: Ctx): Promise<ConnectionCheck[]> => {
      const s = await session(ctx)
      requireCapability(s.actor, 'admin')
      const body = p && typeof p === 'object' ? (p as Record<string, unknown>) : {}
      const cfg: AppConfig = { ...s.config, ...(body.patch === undefined ? {} : validateConfigPatch(body.patch)) }
      return checkConnections(cfg)
    },

    'admin.roles': async (_p: unknown, ctx: Ctx) => {
      const s = await session(ctx)
      requireCapability(s.actor, 'admin')
      return rolesView(await kv.get<RoleAssignments>(K.roles))
    },

    'admin.setRole': async (p: unknown, ctx: Ctx) => {
      const s = await session(ctx)
      requireCapability(s.actor, 'admin')
      const body = obj(p)
      const role = body.role === null ? null : body.role
      if (role !== null && !isPersona(role)) throw badRequest('Role must be one of ceo, cfo, cto, pmo, lead — or null to remove.')
      return rolesView(await setRole(kv, str(body.accountId, 'Account id', 128).trim(), role as Persona | null))
    },
  }

  async function checkConnections(cfg: AppConfig): Promise<ConnectionCheck[]> {
    const jira = deps.jira()
    const confluence = deps.confluence()
    const failed = (e: unknown) => toEnvelopeError(e).message
    const checks: ConnectionCheck[] = []

    // Jira projects: the one thing live mode cannot run without.
    let readable: string[] = []
    if (!cfg.projectKeys.length) {
      checks.push({ id: 'projects', label: 'Jira projects', status: 'error', detail: 'None chosen. Live mode needs at least one.' })
    } else {
      const found = await Promise.all(cfg.projectKeys.map((k) => jira.projectExists(k).then((ok) => ({ k, ok }), (e) => ({ k, ok: false, e }))))
      readable = found.filter((f) => f.ok).map((f) => f.k)
      const missing = found.filter((f) => !f.ok)
      const firstError = missing.find((f) => 'e' in f)
      checks.push(
        missing.length
          ? {
              id: 'projects',
              label: 'Jira projects',
              status: 'error',
              detail: firstError
                ? failed((firstError as { e: unknown }).e)
                : `${missing.map((f) => f.k).join(', ')} ${missing.length === 1 ? "doesn't exist" : "don't exist"} on this site, or you can't see ${missing.length === 1 ? 'it' : 'them'}.`,
            }
          : { id: 'projects', label: 'Jira projects', status: 'ok', detail: `${readable.join(', ')} found.` },
      )
    }

    if (readable.length) {
      try {
        const jql = `project in (${readable.map((k) => `"${k}"`).join(', ')}) ORDER BY updated DESC`
        const some = await jira.search(jql, ['summary'], 1)
        checks.push(
          some.length
            ? { id: 'issues', label: 'Issues', status: 'ok', detail: `You can read issues in ${readable.join(', ')}.` }
            : { id: 'issues', label: 'Issues', status: 'warn', detail: `No issues visible to you in ${readable.join(', ')}. Live mode would be empty.` },
        )
      } catch (e) {
        checks.push({ id: 'issues', label: 'Issues', status: 'error', detail: failed(e) })
      }
    }

    // Decision spaces are optional: without them live mode simply has no decisions.
    if (!cfg.decisionSpaceKeys.length) {
      checks.push({
        id: 'decisionSpaces',
        label: 'Decision spaces',
        status: 'skip',
        detail: 'Optional. Without one, live mode shows no decisions.',
      })
    } else {
      try {
        const ids = await Promise.all(cfg.decisionSpaceKeys.map(async (k) => ({ k, id: await confluence.spaceId(k) })))
        const missing = ids.filter((x) => !x.id).map((x) => x.k)
        if (missing.length) {
          checks.push({ id: 'decisionSpaces', label: 'Decision spaces', status: 'error', detail: `${missing.join(', ')} not found, or you can't see it.` })
        } else {
          checks.push({ id: 'decisionSpaces', label: 'Decision spaces', status: 'ok', detail: `${cfg.decisionSpaceKeys.join(', ')} found.` })
          const { pages } = await confluence.decisionPages(cfg.decisionSpaceKeys, cfg.decisionLabels, 100)
          checks.push(
            pages.length
              ? { id: 'decisionPages', label: 'Decision records', status: 'ok', detail: `${pages.length} page${pages.length === 1 ? '' : 's'} labelled ${cfg.decisionLabels.join(' / ')}.` }
              : {
                  id: 'decisionPages',
                  label: 'Decision records',
                  status: 'warn',
                  detail: `No pages labelled ${cfg.decisionLabels.join(' / ')} in ${cfg.decisionSpaceKeys.join(', ')}.`,
                },
          )
        }
      } catch (e) {
        checks.push({ id: 'decisionSpaces', label: 'Decision spaces', status: 'error', detail: failed(e) })
      }
    }

    if (!cfg.reportSpaceKey) {
      checks.push({ id: 'reportSpace', label: 'Report space', status: 'warn', detail: 'Not set. Publishing reports to Confluence is off until it is.' })
    } else {
      try {
        const id = await confluence.spaceId(cfg.reportSpaceKey)
        checks.push(
          id
            ? { id: 'reportSpace', label: 'Report space', status: 'ok', detail: `Reports publish to ${cfg.reportSpaceKey}.` }
            : { id: 'reportSpace', label: 'Report space', status: 'error', detail: `${cfg.reportSpaceKey} not found, or you can't see it.` },
        )
      } catch (e) {
        checks.push({ id: 'reportSpace', label: 'Report space', status: 'error', detail: failed(e) })
      }
    }

    if (!cfg.defaultProjectKey) {
      checks.push({
        id: 'defaultProject',
        label: 'Default Jira project',
        status: 'warn',
        detail: "Not set. An approved action whose project doesn't exist here can't be created.",
      })
    } else {
      try {
        const ok = await jira.projectExists(cfg.defaultProjectKey)
        checks.push(
          ok
            ? { id: 'defaultProject', label: 'Default Jira project', status: 'ok', detail: `Approved actions fall back to ${cfg.defaultProjectKey}.` }
            : { id: 'defaultProject', label: 'Default Jira project', status: 'error', detail: `${cfg.defaultProjectKey} doesn't exist on this site.` },
        )
      } catch (e) {
        checks.push({ id: 'defaultProject', label: 'Default Jira project', status: 'error', detail: failed(e) })
      }
    }
    return checks
  }

  async function rolesView(roles: RoleAssignments | undefined) {
    const assignments = Object.entries(roles ?? {})
    const ids = assignments.map(([id]) => id)
    const names = new Map<string, string>()
    if (ids.length) {
      const users = await deps.jira().usersBulk(ids).catch((e) => {
        deps.log('role name lookup failed', e)
        return []
      })
      for (const u of users) names.set(u.accountId, u.displayName)
    }
    return assignments.map(([accountId, role]) => ({ accountId, role, name: names.get(accountId) ?? null }))
  }
}

function describeAssignee(id: string): string {
  const name = personName(id)
  return name === 'Unknown user' ? id : name
}

const paragraph = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })

export type Handlers = ReturnType<typeof createHandlers>
