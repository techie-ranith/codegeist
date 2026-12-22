/**
 * The Forge side of the service layer. Imported only by the Forge build — every
 * import site is behind `import.meta.env.MODE === 'forge'` — so `@forge/bridge`
 * never ships in the web bundle.
 *
 * Resolvers answer with an envelope, `{ ok: true, data } | { ok: false, error }`,
 * because Forge flattens thrown errors into a generic failure. `call()` unwraps it,
 * applies any `patch` the resolver returns to the workspace store, and rethrows
 * failures as `ResolverError` carrying the server's own message, so the UI can show
 * "You need permission to edit financial inputs…" rather than "invocation failed".
 */
import { invoke, rovo, router, view } from '@forge/bridge'
import type { Org } from '../data/org'
import { applyOrg, configureServices, type Remote } from '../services'
import { hydrate, replaceState, type WorkspaceState } from '../services/store'
import type { CapabilityKey, Role } from '../state/personas'

export type ErrorCode = 'FORBIDDEN' | 'NOT_FOUND' | 'BAD_REQUEST' | 'CONFIG' | 'UPSTREAM' | 'INTERNAL'

export class ResolverError extends Error {
  readonly code: ErrorCode
  constructor(code: ErrorCode, message: string) {
    super(message)
    this.name = 'ResolverError'
    this.code = code
  }
}

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: ErrorCode; message: string } }

export type AppContext = {
  siteUrl: string
  cloudId: string | null
  accountId: string
  displayName: string
  role: Role
  roleSource: 'assigned' | 'group' | 'site-admin' | 'default'
  admin: boolean
  capabilities: CapabilityKey[]
  mode: 'demo' | 'live'
  clock: 'frozen' | 'live'
  seedVersion: number
  live: { at: string; issues: number; decisions: number } | null
  /** Live mode is on but its read failed: the workspace is demo data, and this says why. */
  liveError: string | null
  reportSpaceKey: string
  reportUnderParent: boolean
}

export type SavedScenario = { id: string; name: string; targetId: string; days: number; includeAi: boolean; savedAt: string }

export type Snapshot = {
  generatedAt: string
  org: Org
  state: WorkspaceState
  scenarios: SavedScenario[]
  directory: Record<string, string>
}

/** Where this iframe was mounted. */
export type Mount = { type: string; issueKey?: string }

export async function call<T>(key: string, payload?: unknown): Promise<T> {
  let res: Envelope<T>
  try {
    const raw = await invoke<Envelope<T>>(key, (payload ?? {}) as Record<string, unknown>)
    // invoke() returns `{ body, metadata }` only when response metadata is requested; unwrap either shape.
    res = raw && typeof raw === 'object' && 'body' in raw && !('ok' in raw) ? (raw.body as Envelope<T>) : (raw as Envelope<T>)
  } catch (e) {
    throw new ResolverError('INTERNAL', `Couldn't reach ImpactMesh (${e instanceof Error ? e.message : 'network error'}). Try again.`)
  }
  if (!res || typeof res !== 'object' || !('ok' in res)) throw new ResolverError('INTERNAL', 'ImpactMesh returned an unexpected response.')
  if (!res.ok) throw new ResolverError(res.error.code, res.error.message)
  const data = res.data as T & { patch?: Partial<WorkspaceState> }
  if (data && typeof data === 'object' && 'patch' in data && data.patch) hydrate(data.patch)
  return data
}

const remote: Remote = { call }

function apply(context: AppContext, snapshot: Snapshot) {
  configureServices({
    latency: 0,
    remote,
    actor: { id: context.accountId, name: context.displayName },
    siteUrl: context.siteUrl,
    directory: snapshot.directory,
  })
  applyOrg(snapshot.org)
  replaceState(snapshot.state)
}

/** Loads everything the UI needs in one invocation and points the service layer at the resolvers. */
export async function boot(): Promise<{ context: AppContext; snapshot: Snapshot; mount: Mount }> {
  const [full, { context, snapshot }] = await Promise.all([
    view.getContext(),
    call<{ context: AppContext; snapshot: Snapshot }>('boot'),
  ])
  apply(context, snapshot)
  const ext = (full?.extension ?? {}) as { type?: string; issue?: { key?: string } }
  return { context, snapshot, mount: { type: ext.type ?? 'unknown', issueKey: ext.issue?.key } }
}

/**
 * Re-pulls the workspace (bypassing the live cache when `fresh`), with the context:
 * a settings change can switch the mode, and the live read can start or stop failing.
 */
export async function refresh(fresh = false): Promise<{ context: AppContext; snapshot: Snapshot }> {
  const { context, snapshot } = await call<{ context: AppContext; snapshot: Snapshot }>('boot', { fresh })
  apply(context, snapshot)
  return { context, snapshot }
}

/** Opens a URL outside the app iframe. The Forge sandbox blocks `target="_blank"`. */
export function openExternal(url: string) {
  return router.open(url)
}

export const AGENT = { key: 'impactmesh-analyst', name: 'ImpactMesh Impact Analyst' }

export async function rovoAvailable(): Promise<boolean> {
  try {
    return await rovo.isEnabled()
  } catch {
    return false
  }
}

/** Opens Rovo chat on the Impact Analyst agent. With no prompt, the agent opens on its conversation starters. */
export function openInRovo(prompt?: string) {
  const text = prompt?.trim()
  return rovo.open({ type: 'forge', agentKey: AGENT.key, agentName: AGENT.name, ...(text ? { prompt: text } : {}) })
}
