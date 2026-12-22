/**
 * Forge entry points. All logic lives in handlers.ts / actions.ts; this file only
 * wires in the real Forge clients and the response envelope.
 */
import Resolver from '@forge/resolver'
import { createActions } from './actions'
import { envelope } from './errors'
import { createHandlers, type Ctx, type Deps } from './handlers'
import { forgeConfluence } from './product/confluence'
import { forgeJira } from './product/jira'
import { forgeKv } from './storage/kv'
import { seedWorkspace } from './storage/seed'

const log = (msg: string, e?: unknown) => console.error(`[impactmesh] ${msg}`, e ?? '')

const deps: Deps = {
  kv: forgeKv(),
  jira: () => forgeJira('user'),
  confluence: () => forgeConfluence(),
  now: () => new Date(),
  log,
}

const handlers = createHandlers(deps)
const resolver = new Resolver()

for (const [key, fn] of Object.entries(handlers)) {
  resolver.define(key, (req) => {
    const c = (req.context ?? {}) as Record<string, any>
    const ctx: Ctx = { accountId: c.accountId, siteUrl: c.siteUrl, cloudId: c.cloudId }
    return envelope(() => (fn as (p: unknown, ctx: Ctx) => unknown)(req.payload, ctx), (e) => log(`resolver ${key} failed`, e))
  })
}

export const handler = resolver.getDefinitions()

// ── Rovo actions ───────────────────────────────────────────────────────────

const actions = createActions(deps)
export const findTarget = actions.findTarget
export const simulate = actions.simulate
export const interventions = actions.interventions
export const stalled = actions.stalled
export const explainPath = actions.explainPath
export const capacity = actions.capacity
export const draftJira = actions.draftJira
export const brief = actions.brief

// ── Lifecycle: seed the demo workspace when the app is installed or upgraded ─

export async function lifecycle(event: { context?: { siteUrl?: string } } = {}) {
  try {
    const seeded = await seedWorkspace(deps.kv, { siteUrl: event.context?.siteUrl, by: 'system', now: new Date() })
    console.log(`[impactmesh] lifecycle: ${seeded ? 'seeded demo workspace' : 'already seeded'}`)
  } catch (e) {
    // Never fail the install over this: snapshot.get seeds lazily on first use.
    log('lifecycle seed failed', e)
  }
}
