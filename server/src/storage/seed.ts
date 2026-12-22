/**
 * Seeds the ImpactMesh demo workspace into Forge Storage — idempotently.
 *
 * Runs from three places: the install/upgrade trigger, the lazy path on the first
 * `snapshot.get` (so a tenant can never be left with an empty app if the trigger
 * didn't fire), and Admin → "Reset demo data" (forced).
 *
 * Ids stay stable (`d-discount`, `e-store`, `SALE-5`) so the guided walkthrough and
 * the pinned figures in the client tests describe what the user actually sees.
 *
 * Version 2 replaced the old demo story with the New Year Sale. Reseeding over an
 * earlier seed also deletes what the old data left behind: audit trails and report
 * snapshots stored under their own keys, and live-mode metadata for pages and
 * issues that no longer exist.
 */
import { seedState, type WorkspaceState } from '../shared/services/store.core'
import { K, SEED_VERSION } from './keys'
import type { KV } from './kv'
import { loadWorkspace, saveWorkspace } from './repo'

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
  const previous = (await kv.get<SeedMarker>(K.seed)) ? await loadWorkspace(kv) : null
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
  if (previous) await deleteLeftovers(kv, previous, seed)
  await kv.set(K.seed, { version: SEED_VERSION, seededAt: opts.now.toISOString(), by: opts.by } satisfies SeedMarker)
  return true
}

/** Keys the previous workspace stored apart from its collections, which the new seed no longer points at. */
async function deleteLeftovers(kv: KV, previous: WorkspaceState, seed: WorkspaceState) {
  const keepProfiles = new Set(seed.profiles.map((p) => p.id))
  const keepReports = new Set(seed.reports.map((r) => r.id))
  const stale = [
    ...previous.profiles.filter((p) => !keepProfiles.has(p.id)).map((p) => K.audit(p.id)),
    ...previous.reports.filter((r) => !keepReports.has(r.id)).map((r) => K.reportSnapshot(r.id)),
    K.issueMeta,
    K.decisionMeta,
  ]
  for (const key of stale) await kv.delete(key)
}
