/**
 * Seeds the ImpactMesh demo workspace into Forge Storage — idempotently.
 *
 * Runs from three places: the install/upgrade trigger, the lazy path on the first
 * `snapshot.get` (so a tenant can never be left with an empty app if the trigger
 * didn't fire), and Admin → "Reset demo data" (forced).
 *
 * Ids stay stable (`d-idp`, `e-auth`, `PLAT-101`) so the guided walkthrough and
 * the pinned figures in the client tests describe what the user actually sees.
 */
import { seedState, type WorkspaceState } from '../shared/services/store.core'
import { K, SEED_VERSION } from './keys'
import type { KV } from './kv'
import { saveWorkspace } from './repo'

const FIXTURE_SITE = 'https://thecompany.atlassian.net'

export type SeedMarker = { version: number; seededAt: string; by: string }

/** Points the fixtures' Confluence links at this site instead of the fictional one. */
export function seedForSite(siteUrl: string | undefined): WorkspaceState {
  const s = seedState()
  if (!siteUrl) return s
  const site = siteUrl.replace(/\/$/, '')
  const rebase = (url: string | undefined) => (url?.startsWith(FIXTURE_SITE) ? site + url.slice(FIXTURE_SITE.length) : url)
  return {
    ...s,
    decisions: s.decisions.map((d) => ({ ...d, confluencePage: { ...d.confluencePage, url: rebase(d.confluencePage.url)! } })),
    reports: s.reports.map((r) => (r.confluenceUrl ? { ...r, confluenceUrl: rebase(r.confluenceUrl) } : r)),
  }
}

export async function isSeeded(kv: KV): Promise<boolean> {
  return (await kv.get<SeedMarker>(K.seed))?.version === SEED_VERSION
}

/**
 * @returns true if it wrote the seed, false if this installation was already seeded.
 */
export async function seedWorkspace(
  kv: KV,
  opts: { siteUrl?: string; force?: boolean; by: string; now: Date },
): Promise<boolean> {
  if (!opts.force && (await isSeeded(kv))) return false
  const empty: WorkspaceState = {
    relationships: [],
    profiles: [],
    rules: seedState().rules,
    reports: [],
    decisions: [],
    issues: [],
    activity: [],
    created: [],
  }
  const seed = seedForSite(opts.siteUrl)
  // Write every collection (rules and each profile's audit trail included) by diffing
  // against a sentinel that matches nothing. On a reset this overwrites user changes;
  // per-user scenarios are left alone, since they belong to people, not the demo.
  await saveWorkspace(kv, { ...empty, rules: { ...empty.rules, stallThresholdDays: -1 } }, seed)
  await kv.set(K.seed, { version: SEED_VERSION, seededAt: opts.now.toISOString(), by: opts.by } satisfies SeedMarker)
  return true
}
