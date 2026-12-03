/**
 * The ImpactMesh demo workspace, shaped for a real Jira + Confluence site.
 *
 * Mirrors client/src/data/{org,issues,decisions}.ts. Keys are the fixture keys
 * (PLAT-101, DEC-07, …); seed-atlassian.mjs maps them to whatever keys Jira
 * actually assigns, and rewrites `{{KEY}}` references in text accordingly.
 *
 * Dates are on the demo clock (DEMO_TODAY) and are shifted to the real date when
 * seeding, unless --no-shift is passed.
 */

export const DEMO_TODAY = '2026-11-09'

/** Fixture project → ImpactMesh team (config.projectTeam). */
export const PROJECTS = [
  { key: 'PLAT', name: 'Platform', team: 'platform' },
  { key: 'GRW', name: 'Growth', team: 'growth' },
  { key: 'ERP', name: 'ERP Migration', team: 'operations' },
]

/** Demo personas. Map them to real accounts with --people; unmapped ones become you. */
export const PEOPLE = {
  nina: 'Nina Hart',
  sam: 'Sam Adeyemi',
  elena: 'Elena Ruiz',
  tom: 'Tom Okafor',
  priya: 'Priya Nair',
  dev: 'Dev Patel',
  sara: 'Sara Kim',
  li: 'Li Wei',
  marcus: 'Marcus Chen',
  ana: 'Ana Souza',
  jonah: 'Jonah Weiss',
  raj: 'Raj Mehta',
  kate: 'Kate Lindqvist',
  omar: 'Omar Haddad',
}

/** Keys match SEED_ORG.epics, so live issues attach to the curated epics and relationships. */
export const EPICS = [
  { key: 'PLAT-80', title: 'API Gateway Cutover', owner: 'dev', start: '2026-09-01', due: '2026-12-04' },
  { key: 'PLAT-100', title: 'Auth Session Rewrite', owner: 'sara', start: '2026-08-18', due: '2026-11-20' },
  { key: 'PLAT-120', title: 'Data Sync Jobs', owner: 'li', start: '2026-09-15', due: '2026-12-18' },
  { key: 'GRW-40', title: 'Onboarding Flow', owner: 'ana', start: '2026-09-08', due: '2027-01-15' },
  { key: 'GRW-60', title: 'Billing Integration', owner: 'jonah', start: '2026-10-01', due: '2026-12-15' },
  { key: 'ERP-1', title: 'ERP Core Cutover', owner: 'omar', start: '2026-08-25', due: '2026-12-01' },
  { key: 'ERP-2', title: 'Finance Ledger Migration', owner: 'raj', start: '2026-10-05', due: '2027-01-10' },
]

/**
 * status: todo | in_progress | blocked | done. Jira has no "blocked" category, so
 * blocked issues go to In Progress and are flagged; ImpactMesh also derives
 * "blocked" from an unresolved "is blocked by" link.
 * blocks: issues this one blocks (a Jira "Blocks" link).
 * dueChange / unassignedFrom: replayed so the issue history shows the change.
 */
export const ISSUES = [
  // ── Auth Session Rewrite (PLAT-100) ──────────────────────────────────────
  { key: 'PLAT-101', title: 'Migrate session store to JWT issuer', type: 'Story', status: 'blocked', assignee: 'sara', epic: 'PLAT-100',
    start: '2026-09-20', due: '2026-11-14', blocks: ['PLAT-81', 'PLAT-109'], dueChange: { from: '2026-10-31' } },
  { key: 'PLAT-102', title: 'Auth service threat model', type: 'Spike', status: 'done', assignee: 'sara', epic: 'PLAT-100',
    start: '2026-08-20', due: '2026-09-05' },
  { key: 'PLAT-104', title: 'Okta tenant contract amendment', type: 'Task', status: 'blocked', assignee: null, epic: 'PLAT-100',
    start: '2026-09-25', due: '2026-10-24', blocks: ['PLAT-101'], unassignedFrom: 'raj',
    description: 'Amend the Okta tenant contract to cover staff and customer identities. Needs an owner in Procurement — nobody has picked it up since it was unassigned.' },
  { key: 'PLAT-105', title: 'Token refresh for mobile clients', type: 'Story', status: 'in_progress', assignee: 'dev', epic: 'PLAT-100',
    start: '2026-10-12', due: '2026-11-21' },
  { key: 'PLAT-107', title: 'Session revocation endpoint', type: 'Story', status: 'todo', assignee: 'sara', epic: 'PLAT-100',
    start: '2026-11-10', due: '2026-11-28' },
  { key: 'PLAT-109', title: 'Load test new auth service', type: 'Task', status: 'blocked', assignee: 'li', epic: 'PLAT-100',
    start: '2026-10-20', due: '2026-11-18' },
  { key: 'PLAT-110', title: 'Deprecate LDAP bind in legacy apps', type: 'Task', status: 'todo', assignee: 'dev', epic: 'PLAT-100',
    start: '2026-11-16', due: '2026-12-04' },
  // ── API Gateway Cutover (PLAT-80) ────────────────────────────────────────
  { key: 'PLAT-81', title: 'Cut over partner traffic to Kong', type: 'Story', status: 'blocked', assignee: 'dev', epic: 'PLAT-80',
    start: '2026-10-15', due: '2026-11-27', blocks: ['GRW-62', 'PLAT-121'] },
  { key: 'PLAT-83', title: 'Rate-limit policies for public APIs', type: 'Story', status: 'in_progress', assignee: 'dev', epic: 'PLAT-80',
    start: '2026-10-05', due: '2026-11-20' },
  { key: 'PLAT-85', title: 'Gateway observability dashboards', type: 'Task', status: 'done', assignee: 'li', epic: 'PLAT-80',
    start: '2026-09-08', due: '2026-10-02' },
  { key: 'PLAT-86', title: 'Decommission legacy gateway VMs', type: 'Task', status: 'todo', assignee: 'li', epic: 'PLAT-80',
    start: '2026-12-01', due: '2026-12-11',
    description: 'Shut down the legacy NGINX gateway VMs once partner traffic is on Kong. Pending cloud vendor decision (DEC-16).' },
  { key: 'PLAT-88', title: 'mTLS between gateway and services', type: 'Story', status: 'in_progress', assignee: 'sara', epic: 'PLAT-80',
    start: '2026-10-10', due: '2026-11-25' },
  // ── Data Sync Jobs (PLAT-120) ────────────────────────────────────────────
  { key: 'PLAT-121', title: 'Streaming CDC connector for orders', type: 'Story', status: 'in_progress', assignee: 'li', epic: 'PLAT-120',
    start: '2026-10-19', due: '2026-12-04', blocks: ['ERP-17'] },
  { key: 'PLAT-123', title: 'Backfill historical ledger events', type: 'Task', status: 'todo', assignee: null, epic: 'PLAT-120',
    start: '2026-11-02', due: '2026-12-11', blocks: ['ERP-22'],
    description: 'Backfill historical ledger events into the streaming pipeline. Finance’s ledger import ({{ERP-22}}) waits on it.' },
  { key: 'PLAT-125', title: 'Retire nightly batch job', type: 'Task', status: 'todo', assignee: 'li', epic: 'PLAT-120',
    start: '2026-12-07', due: '2026-12-18' },
  // ── Onboarding Flow (GRW-40) ─────────────────────────────────────────────
  { key: 'GRW-41', title: 'e-KYC provider integration', type: 'Story', status: 'in_progress', assignee: 'jonah', epic: 'GRW-40',
    start: '2026-10-26', due: '2026-12-11' },
  { key: 'GRW-43', title: 'Progressive profile steps', type: 'Story', status: 'done', assignee: 'ana', epic: 'GRW-40',
    start: '2026-09-10', due: '2026-10-16' },
  { key: 'GRW-44', title: 'Onboarding analytics events', type: 'Task', status: 'in_progress', assignee: 'jonah', epic: 'GRW-40',
    start: '2026-11-02', due: '2026-11-27' },
  // Deliberately NOT linked to PLAT-101: this is the dependency ImpactMesh's AI infers.
  { key: 'GRW-46', title: 'Reuse auth session in onboarding', type: 'Story', status: 'blocked', assignee: 'jonah', epic: 'GRW-40',
    start: '2026-10-28', due: '2026-12-04',
    description: 'Sign-up should hand the user straight into an authenticated session. Uses the new session tokens from {{PLAT-101}}.' },
  { key: 'GRW-47', title: 'Welcome email journey', type: 'Task', status: 'todo', assignee: 'ana', epic: 'GRW-40',
    start: '2026-12-07', due: '2026-12-22' },
  // ── Billing Integration (GRW-60) ─────────────────────────────────────────
  { key: 'GRW-61', title: 'Stripe customer sync', type: 'Story', status: 'in_progress', assignee: 'jonah', epic: 'GRW-60',
    start: '2026-10-19', due: '2026-11-27' },
  { key: 'GRW-62', title: 'Checkout via partner API gateway', type: 'Story', status: 'blocked', assignee: 'jonah', epic: 'GRW-60',
    start: '2026-11-02', due: '2026-12-08', dueChange: { from: '2026-11-30' } },
  { key: 'GRW-63', title: 'Invoice PDF rendering', type: 'Task', status: 'done', assignee: 'jonah', epic: 'GRW-60',
    start: '2026-10-05', due: '2026-10-23' },
  { key: 'GRW-65', title: 'EU VAT rules for checkout', type: 'Story', status: 'todo', assignee: 'ana', epic: 'GRW-60',
    start: '2026-11-23', due: '2026-12-14',
    description: 'VAT handling per EU member state for the one-page checkout. Implements DEC-12 one-page checkout.' },
  // ── ERP Core Cutover (ERP-1) ─────────────────────────────────────────────
  { key: 'ERP-12', title: 'Cutover runbook dry-run', type: 'Task', status: 'blocked', assignee: 'omar', epic: 'ERP-1',
    start: '2026-10-06', due: '2026-11-13', blocks: ['ERP-14'], dueChange: { from: '2026-10-30' } },
  { key: 'ERP-14', title: 'Freeze legacy ERP writes', type: 'Task', status: 'todo', assignee: 'kate', epic: 'ERP-1',
    start: '2026-11-23', due: '2026-11-28' },
  { key: 'ERP-17', title: 'Order sync validation', type: 'Story', status: 'blocked', assignee: 'kate', epic: 'ERP-1',
    start: '2026-10-26', due: '2026-11-25' },
  { key: 'ERP-19', title: 'Data migration rehearsal #2', type: 'Task', status: 'in_progress', assignee: 'omar', epic: 'ERP-1',
    start: '2026-11-02', due: '2026-11-20' },
  { key: 'ERP-21', title: 'Vendor master clean-up', type: 'Task', status: 'done', assignee: 'kate', epic: 'ERP-1',
    start: '2026-09-01', due: '2026-10-09' },
  // ── Finance Ledger Migration (ERP-2) ─────────────────────────────────────
  { key: 'ERP-22', title: 'Ledger opening balances import', type: 'Story', status: 'blocked', assignee: 'raj', epic: 'ERP-2',
    start: '2026-10-26', due: '2026-12-04' },
  { key: 'ERP-25', title: 'Chart of accounts mapping', type: 'Task', status: 'in_progress', assignee: 'raj', epic: 'ERP-2',
    start: '2026-10-12', due: '2026-11-20' },
  { key: 'ERP-28', title: 'Finance UAT sign-off', type: 'Task', status: 'todo', assignee: 'elena', epic: 'ERP-2',
    start: '2026-12-14', due: '2027-01-06' },
  { key: 'ERP-30', title: 'Parallel run reconciliation', type: 'Task', status: 'todo', assignee: 'raj', epic: 'ERP-2',
    start: '2026-12-21', due: '2027-01-10' },
]

/**
 * Confluence decision records. The title carries the DEC key (mapDecision's
 * decisionKey() reads it); `issues` are the Jira keys the page links to, which is
 * how ImpactMesh connects a decision to its execution and measures progress.
 * valuePerDay is printed on the page for people to copy into ImpactMesh — the app
 * never reads money from page text.
 */
export const DECISIONS = [
  { key: 'DEC-07', title: 'Consolidate on a single identity provider', owner: 'sam', approvedAt: '2026-08-04',
    text: 'We will retire the legacy LDAP-backed session service and consolidate all customer and staff authentication on a single identity provider (Okta) before the gateway go-live. Session tokens move to short-lived JWTs issued by the new auth service.',
    issues: ['PLAT-101', 'PLAT-104', 'PLAT-109'], valuePerDay: 20000, valueBasis: 'Auth-gated checkout revenue + dual IdP licence run-cost' },
  { key: 'DEC-09', title: 'Standardise on Kong for the API gateway', owner: 'priya', approvedAt: '2026-07-22',
    text: 'All partner and public APIs will route through a single Kong gateway. The legacy NGINX gateway is decommissioned once partner traffic is cut over.',
    issues: ['PLAT-81', 'PLAT-83', 'PLAT-88'], valuePerDay: 15500, valueBasis: 'Gateway licence overlap + delayed partner API revenue' },
  { key: 'DEC-11', title: 'Big-bang ERP cutover over a single weekend', owner: 'tom', approvedAt: '2026-09-02',
    text: 'The ERP migration will cut over in a single weekend window rather than a phased rollout. Legacy ERP writes are frozen 48 hours before cutover and the parallel run lasts two weeks.',
    issues: ['ERP-12', 'ERP-14', 'ERP-17'], valuePerDay: 25000, valueBasis: 'Legacy ERP + contractor run-cost avoided after go-live' },
  { key: 'DEC-12', title: 'Launch one-page checkout in EU markets', owner: 'marcus', approvedAt: '2026-08-11',
    text: 'Growth will launch a one-page checkout for EU customers together with the Stripe billing integration, including EU VAT handling.',
    issues: [], valuePerDay: 12500, valueBasis: 'EU checkout conversion uplift' },
  { key: 'DEC-14', title: 'Introduce usage-based pricing tier', owner: 'elena', approvedAt: '2026-07-30',
    text: 'Introduce a usage-based pricing tier for API customers, billed monthly through the new billing provider.',
    issues: [], valuePerDay: 4500, valueBasis: 'Incremental API revenue from usage tier' },
  { key: 'DEC-15', title: 'Replace nightly batch sync with streaming', owner: 'li', approvedAt: '2026-09-10',
    text: 'Nightly batch synchronisation between commerce and finance systems will be replaced with change-data-capture streaming.',
    issues: ['PLAT-121', 'PLAT-123', 'PLAT-125'], valuePerDay: 8750, valueBasis: 'Reconciliation labour + late-data incidents' },
  { key: 'DEC-16', title: 'Consolidate onto one cloud vendor', owner: 'sam', approvedAt: '2026-08-20',
    text: 'All new workloads land on a single cloud vendor; duplicate commitments expire at renewal.',
    issues: ['PLAT-86'], valuePerDay: 10000, valueBasis: 'Duplicate cloud commit spend' },
  { key: 'DEC-17', title: 'Adopt e-KYC for customer onboarding', owner: 'ana', approvedAt: '2026-09-28',
    text: 'New customers verify identity with an e-KYC provider inside the onboarding flow; branch visits become optional.',
    issues: ['GRW-41', 'GRW-44'], valuePerDay: 1100, valueBasis: 'Onboarding benefit $400,000/yr ÷ 365' },
  { key: 'DEC-18', title: 'Backfill two platform SRE roles', owner: 'priya', approvedAt: '2026-10-06',
    text: 'Approve two SRE backfills for the Platform team to bring capacity back under 100%.',
    issues: [], valuePerDay: 0, valueBasis: 'Capacity relief (non-financial)' },
  { key: 'DEC-19', title: 'Use Stripe as the billing provider', owner: 'jonah', approvedAt: '2026-09-15',
    text: 'Stripe is the billing provider for all digital products; invoices and customer records sync from Stripe.',
    issues: ['GRW-61', 'GRW-63'], valuePerDay: 13699, valueBasis: 'Digital revenue $5,000,000 ÷ 365' },
]
