/**
 * Runs the client's service layer inside a resolver.
 *
 * `shared/services` is the exact module the browser runs (synced from client/src).
 * Each invocation loads the tenant's workspace into its store and then calls the
 * same functions the UI calls — simulateNow, interventionsNow, decisionsNow,
 * answerPrompt, mutations.* — so the server can never compute a different number
 * than the screen shows.
 *
 * Forge may reuse a warm container across invocations, so this always replaces
 * everything (org, state, actor, name directory); nothing carries over.
 */
import type { Org } from './shared/data/org'
import { applyOrg, configureServices } from './shared/services/index'
import { replaceState, type WorkspaceState } from './shared/services/store.core'

export function loadEngine(input: {
  state: WorkspaceState
  org: Org
  actor: { id: string; name: string }
  siteUrl?: string
  directory: Record<string, string>
}) {
  configureServices({
    latency: 0,
    remote: null,
    actor: input.actor,
    siteUrl: input.siteUrl ?? 'https://atlassian.net',
    directory: input.directory,
  })
  applyOrg(input.org)
  replaceState(input.state)
}
