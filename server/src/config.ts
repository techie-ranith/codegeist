/**
 * Per-installation app configuration (Forge Storage is installation-scoped, so
 * every site gets its own). Edited by site admins in Admin → Connections.
 */
import type { TeamId } from './shared/data/types'
import type { Persona } from './shared/data/types'
import { isPersona } from './shared/state/personas'
import { badRequest } from './errors'
import { K } from './storage/keys'
import type { KV } from './storage/kv'

export type AppConfig = {
  /**
   * `demo`: the seeded ImpactMesh workspace (frozen clock, the $2.1M story).
   * `live`: issues from Jira and decisions from Confluence, joined with app data.
   */
  mode: 'demo' | 'live'
  /** `frozen` keeps the demo date so the seeded figures stay exact. */
  clock: 'frozen' | 'live'
  /** Jira projects the live read is bounded to. */
  projectKeys: string[]
  /** Project key → ImpactMesh team. Unmapped projects fall back to `platform`. */
  projectTeam: Record<string, TeamId>
  /** Where approved interventions are created if the draft's project doesn't exist on this site. */
  defaultProjectKey: string
  /** Confluence spaces scanned for decision records in live mode. */
  decisionSpaceKeys: string[]
  /** Labels that mark a page as a decision record. */
  decisionLabels: string[]
  /** Space (and optional parent page) that published reports go to. */
  reportSpaceKey: string
  reportParentPageId: string
  /** Optional custom-field ids. Empty means "derive it another way". */
  fields: { startDate: string; flagged: string }
  /** Jira has no "blocked" status category; these status names count as blocked. */
  blockedStatusNames: string[]
  /** Atlassian group name → role, for assigning roles in bulk. */
  groupRoles: Record<string, Persona>
  /** Cap on the live Jira pull, to stay well inside the 25s function budget. */
  maxIssues: number
}

export const DEFAULT_CONFIG: AppConfig = {
  mode: 'demo',
  clock: 'frozen',
  projectKeys: [],
  projectTeam: {},
  defaultProjectKey: '',
  decisionSpaceKeys: [],
  decisionLabels: ['decision', 'adr'],
  reportSpaceKey: '',
  reportParentPageId: '',
  fields: { startDate: '', flagged: '' },
  blockedStatusNames: ['Blocked', 'On Hold', 'Waiting'],
  groupRoles: {},
  maxIssues: 200,
}

const TEAMS: TeamId[] = ['platform', 'growth', 'finance', 'operations']
const PROJECT_KEY = /^[A-Z][A-Z0-9_]{1,9}$/
const SPACE_KEY = /^~?[A-Za-z0-9_]{1,255}$/

export async function loadConfig(kv: KV): Promise<AppConfig> {
  const stored = await kv.get<Partial<AppConfig>>(K.config)
  return { ...DEFAULT_CONFIG, ...stored, fields: { ...DEFAULT_CONFIG.fields, ...stored?.fields } }
}

const strings = (v: unknown, field: string): string[] => {
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) throw badRequest(`${field} must be a list of strings.`)
  return [...new Set(v.map((x) => x.trim()).filter(Boolean))]
}

/** Validates an admin's partial update. Anything unknown or malformed is rejected, not ignored. */
export function validateConfigPatch(patch: unknown): Partial<AppConfig> {
  if (!patch || typeof patch !== 'object') throw badRequest('Config update must be an object.')
  const p = patch as Record<string, unknown>
  const out: Partial<AppConfig> = {}
  for (const key of Object.keys(p)) {
    const v = p[key]
    switch (key) {
      case 'mode':
        if (v !== 'demo' && v !== 'live') throw badRequest('Mode must be “demo” or “live”.')
        out.mode = v
        break
      case 'clock':
        if (v !== 'frozen' && v !== 'live') throw badRequest('Clock must be “frozen” or “live”.')
        out.clock = v
        break
      case 'projectKeys': {
        const keys = strings(v, 'Project keys').map((k) => k.toUpperCase())
        const bad = keys.find((k) => !PROJECT_KEY.test(k))
        if (bad) throw badRequest(`“${bad}” is not a valid Jira project key.`)
        out.projectKeys = keys
        break
      }
      case 'defaultProjectKey': {
        const k = String(v ?? '').trim().toUpperCase()
        if (k && !PROJECT_KEY.test(k)) throw badRequest(`“${k}” is not a valid Jira project key.`)
        out.defaultProjectKey = k
        break
      }
      case 'projectTeam': {
        if (!v || typeof v !== 'object') throw badRequest('Project teams must be a mapping.')
        const map: Record<string, TeamId> = {}
        for (const [proj, team] of Object.entries(v as Record<string, unknown>)) {
          if (!TEAMS.includes(team as TeamId)) throw badRequest(`“${String(team)}” is not a team (${TEAMS.join(', ')}).`)
          map[proj.toUpperCase()] = team as TeamId
        }
        out.projectTeam = map
        break
      }
      case 'decisionSpaceKeys':
      case 'decisionLabels':
      case 'blockedStatusNames': {
        const list = strings(v, key)
        if (key === 'decisionSpaceKeys') {
          const bad = list.find((k) => !SPACE_KEY.test(k))
          if (bad) throw badRequest(`“${bad}” is not a valid Confluence space key.`)
        }
        out[key] = list
        break
      }
      case 'reportSpaceKey': {
        const k = String(v ?? '').trim()
        if (k && !SPACE_KEY.test(k)) throw badRequest(`“${k}” is not a valid Confluence space key.`)
        out.reportSpaceKey = k
        break
      }
      case 'reportParentPageId': {
        const id = String(v ?? '').trim()
        if (id && !/^\d+$/.test(id)) throw badRequest('Parent page id must be numeric.')
        out.reportParentPageId = id
        break
      }
      case 'fields': {
        if (!v || typeof v !== 'object') throw badRequest('Fields must be an object.')
        const f = v as Record<string, unknown>
        const field = (x: unknown) => {
          const s = String(x ?? '').trim()
          if (s && !/^customfield_\d+$/.test(s)) throw badRequest(`“${s}” is not a custom field id (customfield_12345).`)
          return s
        }
        out.fields = { startDate: field(f.startDate), flagged: field(f.flagged) }
        break
      }
      case 'groupRoles': {
        if (!v || typeof v !== 'object') throw badRequest('Group roles must be a mapping.')
        const map: Record<string, Persona> = {}
        for (const [group, role] of Object.entries(v as Record<string, unknown>)) {
          if (!isPersona(role)) throw badRequest(`“${String(role)}” is not a role.`)
          map[group.trim()] = role
        }
        out.groupRoles = map
        break
      }
      case 'maxIssues': {
        const n = Number(v)
        if (!Number.isInteger(n) || n < 1 || n > 1000) throw badRequest('Max issues must be between 1 and 1000.')
        out.maxIssues = n
        break
      }
      default:
        throw badRequest(`Unknown setting “${key}”.`)
    }
  }
  return out
}

export async function saveConfig(kv: KV, patch: Partial<AppConfig>): Promise<AppConfig> {
  const next = { ...(await loadConfig(kv)), ...patch }
  await kv.set(K.config, next)
  return next
}
