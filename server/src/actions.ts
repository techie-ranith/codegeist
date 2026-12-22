/**
 * Rovo agent actions for "ImpactMesh Impact Analyst".
 *
 * The rule the codebase states twice — "the AI layer only explains, it never
 * computes" — is enforced here structurally: every action returns numbers produced
 * by the shared engine, already formatted, together with each Calculation's
 * `expression` (the formula with its inputs substituted). The agent's prompt
 * forbids arithmetic; these payloads give it nothing to do but quote.
 *
 * Every action is read-only (`actionVerb: GET`). `draft-jira-action` returns a
 * draft and creates nothing — JiraApproveModal stays the only path to a write.
 */
import { loadConfig } from './config'
import { loadEngine } from './engine'
import type { Deps } from './handlers'
import { usd } from './shared/lib/format'
import { explainSimulation, findTarget, pathTo } from './shared/services/explain'
import {
  briefNow,
  decisionsNow,
  deferredSummaryNow,
  describeNode,
  graphSnapshot,
  interventionSpecsNow,
  interventionsNow,
  listTeams,
  personName,
  resolveTarget,
  rulesNow,
  simulateNow,
} from './shared/services/index'
import { getState } from './shared/services/store.core'
import { loadTenant } from './tenant'

type ActionPayload = Record<string, unknown> & { context?: Record<string, unknown> }
type ActionResult = Record<string, unknown>
/** Forge's second argument to a function: who is calling. */
export type Runtime = { principal?: { accountId?: string } }

const label = (id: string) => describeNode(id)?.label ?? id

async function prepare(deps: Deps, payload: ActionPayload, runtime: Runtime | undefined) {
  const ctx = payload.context ?? {}
  const siteUrl = typeof ctx.siteUrl === 'string' ? ctx.siteUrl : undefined
  const config = await loadConfig(deps.kv)
  // Live data is read as this user, so it is cached as this user too.
  const tenant = await loadTenant(deps, { config, siteUrl, actorId: runtime?.principal?.accountId })
  loadEngine({ state: tenant.state, org: tenant.org, actor: { id: 'rovo', name: 'Rovo' }, siteUrl, directory: tenant.directory })
  return { siteUrl, config }
}

function days(v: unknown): number {
  const n = Math.round(Number(v))
  if (!Number.isFinite(n) || n < 0 || n > 3650) throw new Error('Delay must be a whole number of days between 0 and 3650.')
  return n
}

function requireTarget(v: unknown): string {
  const id = typeof v === 'string' ? v.trim() : ''
  if (!id || !describeNode(resolveTarget(id))) {
    throw new Error(`“${id}” is not a known target id. Call find-target first and pass one of the ids it returns.`)
  }
  return id
}

/** Turns failures into something the agent can relay instead of a generic error. */
async function guarded(deps: Deps, name: string, fn: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await fn()
  } catch (e) {
    deps.log(`rovo action ${name} failed`, e)
    return { error: e instanceof Error ? e.message : 'The action failed.', figuresAvailable: false }
  }
}

export function createActions(deps: Deps) {
  return {
    findTarget: (payload: ActionPayload, runtime?: Runtime) =>
      guarded(deps, 'find-target', async () => {
        await prepare(deps, payload, runtime)
        const query = String(payload.query ?? '')
        const matches = findTarget(query, 5)
        return {
          query,
          matches: matches.map((m) => ({ id: m.id, kind: m.kind, name: m.label, ref: m.ref ?? null, detail: m.sub })),
          note: matches.length ? 'Pass the chosen id to simulate-delay.' : 'Nothing matched. Ask the user to name an epic, decision or ticket.',
        }
      }),

    simulate: (payload: ActionPayload, runtime?: Runtime) =>
      guarded(deps, 'simulate-delay', async () => {
        await prepare(deps, payload, runtime)
        const targetId = requireTarget(payload.targetId)
        const d = days(payload.days)
        const includeAi = typeof payload.includeAiInferred === 'boolean' ? payload.includeAiInferred : rulesNow().includeAiInferredInSimulation
        const result = simulateNow(targetId, d, includeAi)
        const ex = explainSimulation(result)
        return {
          target: { id: targetId, name: label(resolveTarget(targetId)) },
          delayDays: d,
          includedAiInferredLinks: includeAi,
          headline: ex.headline,
          explanation: ex.paragraphs,
          totals: {
            total: usd(result.totals.total),
            cost: usd(result.totals.cost),
            revenueTiming: usd(result.totals.revenue),
            grossProfitTiming: usd(result.totals.grossProfit),
            delayedBenefit: usd(result.totals.benefit),
          },
          calculations: result.calculations.map((c) => ({ label: c.label, formula: c.expression, amount: usd(c.result) })),
          mostDelayed: result.affected
            .filter((a) => a.depth > 0)
            .sort((a, b) => b.delayDays - a.delayDays || a.depth - b.depth)
            .slice(0, 5)
            .map((a) => ({ name: label(a.id), delayDays: a.delayDays, levelsDownstream: a.depth })),
          downstreamCount: result.affected.filter((a) => a.depth > 0).length,
          absorbedBySlack: result.absorbed.map((a) => ({ name: label(a.id), slackDays: a.slackDays, delayReaching: a.incomingDays })),
          confidence: `${result.confidence.confirmedPct}% of the path is confirmed (${result.confidence.confirmed} confirmed, ${result.confidence.inferred} AI-inferred links)`,
          aiInferredLinksOnPath: ex.citations.filter((c) => c.inferred).map((c) => `${c.from} → ${c.to}`),
          openInImpactMesh: `/simulator?target=${encodeURIComponent(targetId)}&days=${d}`,
        }
      }),

    interventions: (payload: ActionPayload, runtime?: Runtime) =>
      guarded(deps, 'list-interventions', async () => {
        await prepare(deps, payload, runtime)
        const targetId = requireTarget(payload.targetId)
        const d = days(payload.days)
        return {
          target: label(resolveTarget(targetId)),
          delayDays: d,
          options: interventionsNow(targetId, d).map((i) => ({
            id: i.id,
            title: i.title,
            description: i.description,
            daysRecovered: i.daysRecovered,
            cost: usd(i.cost.result),
            exposureAvoided: usd(i.avoided.result),
            avoidedFormula: i.avoided.expression,
            netValue: usd(i.net),
            risk: i.risk,
            riskNote: i.riskNote,
            recommended: i.recommended,
          })),
        }
      }),

    stalled: (payload: ActionPayload, runtime?: Runtime) =>
      guarded(deps, 'list-stalled-decisions', async () => {
        await prepare(deps, payload, runtime)
        const summary = deferredSummaryNow()
        const stalled = decisionsNow()
          .filter((d) => d.deferred)
          .sort((a, b) => b.deferred!.result - a.deferred!.result)
        return {
          thresholdDays: summary.threshold,
          count: summary.count,
          totalDeferred: usd(summary.total),
          decisions: stalled.map((d) => ({
            key: d.key,
            title: d.title,
            owner: personName(d.ownerId),
            daysWithoutUpdate: d.daysSinceUpdate,
            status: d.status.replace('_', ' '),
            deferredValue: usd(d.deferred!.result),
            formula: d.deferred!.expression,
            page: d.confluencePage.url,
          })),
        }
      }),

    explainPath: (payload: ActionPayload, runtime?: Runtime) =>
      guarded(deps, 'explain-path', async () => {
        await prepare(deps, payload, runtime)
        const fromId = requireTarget(payload.fromId)
        const toId = String(payload.toId ?? '').trim()
        if (!describeNode(toId)) throw new Error(`“${toId}” is not a known id. Call find-target first.`)
        // A one-day slip with AI links included reveals the dependency path, not a cost.
        const result = simulateNow(fromId, 1, true)
        const path = pathTo(result, toId)
        if (!path.length) return { connected: false, from: label(resolveTarget(fromId)), to: label(toId) }
        const edges = graphSnapshot().edges
        const rels = new Map(getState().relationships.map((r) => [r.id, r]))
        const byId = new Map(result.affected.map((a) => [a.id, a]))
        return {
          connected: true,
          from: label(resolveTarget(fromId)),
          to: label(toId),
          steps: path.slice(1).map((id) => {
            const edge = edges.find((e) => e.id === byId.get(id)?.viaEdgeId)
            const rel = edge ? rels.get(edge.id) : undefined
            return {
              from: label(edge?.from ?? ''),
              to: label(id),
              relationship: edge?.label ?? 'rolls up to',
              source: edge?.source ?? 'jira',
              aiInferredUnconfirmed: edge ? edge.source === 'ai-inferred' && !edge.confirmed : false,
              evidence: rel?.evidence?.map((ev) => `${ev.source}: ${ev.snippet}`) ?? [],
            }
          }),
        }
      }),

    capacity: (payload: ActionPayload, runtime?: Runtime) =>
      guarded(deps, 'team-capacity', async () => {
        await prepare(deps, payload, runtime)
        const threshold = rulesNow().capacityWarningPct
        return {
          warningThresholdPct: threshold,
          teams: [...listTeams()]
            .sort((a, b) => b.capacityPct - a.capacityPct)
            .map((t) => ({
              team: t.name,
              plannedCapacityPct: t.capacityPct,
              headcount: t.headcount,
              lead: personName(t.leadId),
              overThreshold: t.capacityPct > threshold,
            })),
        }
      }),

    brief: (payload: ActionPayload, runtime?: Runtime) =>
      guarded(deps, 'get-executive-brief', async () => {
        await prepare(deps, payload, runtime)
        const b = briefNow()
        const r = b.recommendation
        const lights = { healthy: 'green', watch: 'amber', attention: 'red', info: 'grey' } as const
        return {
          headline: b.headline,
          valueAtRisk: usd(b.valueAtRisk.total),
          valueAtRiskFormula: b.valueAtRisk.note ?? null,
          stalledDecisions: { count: b.stalled.count, totalDeferred: usd(b.stalled.total), thresholdDays: b.stalled.threshold },
          biggestCause: b.topRisk
            ? {
                name: b.topRisk.label,
                ref: b.topRisk.ref ?? null,
                owner: b.topRisk.ownerName,
                why: b.topRisk.reason,
                amount: usd(b.topRisk.value),
                waitingOnDecision: b.topRisk.waitingOn
                  ? `${b.topRisk.waitingOn.key} “${b.topRisk.waitingOn.title}” (owner ${b.topRisk.waitingOn.ownerName}, ${b.topRisk.waitingOn.daysSinceUpdate} days without an update)`
                  : null,
              }
            : null,
          recommendation: r
            ? {
                interventionId: r.id,
                title: r.title,
                description: r.description,
                daysRecovered: `${r.daysRecovered} of ${r.slipDays} days`,
                lossAvoided: usd(r.avoided.result),
                lossAvoidedFormula: r.avoided.expression,
                cost: usd(r.cost.result),
                risk: `${r.risk} — ${r.riskNote}`,
                approveIn: '/brief',
                draftWith: { targetId: r.targetId, days: r.slipDays, interventionId: r.id },
              }
            : null,
          goals: b.goals.map((g) => ({
            goal: g.title,
            light: lights[g.health],
            status: g.status,
            progress: `${g.progressPct}%`,
            owner: g.ownerName,
            exposureIfWorkSlips: `${usd(g.exposure.total)} over ${g.exposure.days} days`,
          })),
          goalsOnTrack: `${b.goalsOnTrack} of ${b.goals.length}`,
          openInImpactMesh: '/brief',
        }
      }),

    draftJira: (payload: ActionPayload, runtime?: Runtime) =>
      guarded(deps, 'draft-jira-action', async () => {
        await prepare(deps, payload, runtime)
        const targetId = requireTarget(payload.targetId)
        const d = days(payload.days)
        const id = String(payload.interventionId ?? '')
        const spec = interventionSpecsNow(targetId, d).find((s) => s.id === id)
        if (!spec) throw new Error(`No “${id}” intervention for this scenario. Use list-interventions to see the options.`)
        return {
          draftOnly: true,
          createsNothing: 'This is a draft. Nothing has been created in Jira. The user must approve it in ImpactMesh.',
          approveIn: `/simulator?target=${encodeURIComponent(targetId)}&days=${d}`,
          draft: {
            project: spec.jira.project,
            issueType: spec.jira.issueType,
            summary: spec.jira.summary,
            suggestedAssignee: personName(spec.jira.assigneeId),
            links: spec.jira.links.map((l) => `${l.type} ${l.key}`),
            labels: spec.jira.labels,
          },
        }
      }),
  }
}
