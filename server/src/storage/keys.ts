/**
 * Forge Storage layout. KVS is installation-scoped, so tenant isolation is free;
 * it is NOT user-scoped, so per-user data carries the accountId in its key.
 *
 * Collections live in separate keys so no single value approaches Forge's
 * 240 KiB ceiling. The two that grow without bound are split further:
 * financial audit trails get a key per profile, and published report snapshots
 * a key per report. Activity is a capped ring buffer.
 */

/** Bump to force a reseed on the next upgrade (e.g. after the fixtures change). */
export const SEED_VERSION = 2

export const ACTIVITY_CAP = 200
export const CREATED_CAP = 200
export const LIVE_CACHE_TTL_MS = 5 * 60 * 1000

export const K = {
  seed: 'v1:seed',
  config: 'v1:config',
  roles: 'v1:roles',
  /** accountId → display name of anyone who has written, for activity/audit labels. */
  directory: 'v1:directory',

  // Workspace collections (MockState).
  relationships: 'v1:relationships',
  profiles: 'v1:profiles',
  rules: 'v1:rules',
  reports: 'v1:reports',
  decisions: 'v1:decisions',
  issues: 'v1:issues',
  activity: 'v1:activity',
  created: 'v1:created',

  /** App-owned metadata joined onto live Jira issues / Confluence decisions. */
  issueMeta: 'v1:issuemeta',
  decisionMeta: 'v1:decisionmeta',
  /** Retired: the old site-wide live cache. Only deleted now, never read. */
  liveCache: 'v1:cache:live',
  /** Bumped to invalidate every user's live cache at once. */
  liveCacheGeneration: 'v1:cache:live-gen',
  /** A user's last live Jira/Confluence pull — per user, because it is read as that user. */
  liveCacheFor: (accountId: string) => `v1:cache:user:${accountId}`,

  audit: (profileId: string) => `v1:audit:${profileId}`,
  reportSnapshot: (reportId: string) => `v1:report:${reportId}`,
  scenarios: (accountId: string) => `v1:scenarios:${accountId}`,
} as const

/** Forge keys allow a restricted character set; ids from fixtures and Atlassian are within it. */
export function assertKeyPart(part: string, what: string) {
  if (!/^[A-Za-z0-9:._\-]{1,200}$/.test(part)) throw new Error(`Invalid ${what} for a storage key: ${part}`)
}
