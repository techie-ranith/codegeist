/**
 * The ImpactMesh demo workspace, shaped for a real Jira + Confluence site.
 *
 * Mirrors client/src/data/{org,issues,decisions}.ts: an online shop's New Year Sale.
 * Keys are the fixture keys (SALE-5, DEC-01, …); seed-atlassian.mjs maps them to
 * whatever keys Jira actually assigns, and rewrites `{{KEY}}` references in text.
 *
 * Dates are on the demo clock (DEMO_TODAY) and are shifted to the real date when
 * seeding, unless --no-shift is passed.
 */

export const DEMO_TODAY = '2026-12-22'

/** Fixture project → ImpactMesh team (config.projectTeam). */
export const PROJECTS = [{ key: 'SALE', name: 'New Year Sale', team: 'platform' }]

/** Demo personas. Map them to real accounts with --people; unmapped ones become you. */
export const PEOPLE = {
  grace: 'Grace Miller',
  dinesh: 'Dinesh Perera',
  leo: 'Leo Martin',
  nina: 'Nina Shah',
  ben: 'Ben Carter',
}

/** Keys match SEED_ORG.epics, so live issues attach to the curated epics and relationships. */
export const EPICS = [
  { key: 'SALE-1', title: 'Get the online store ready', owner: 'dinesh', start: '2026-11-23', due: '2027-01-01' },
  { key: 'SALE-2', title: 'Tell customers about the sale', owner: 'leo', start: '2026-12-01', due: '2026-12-31' },
  { key: 'SALE-3', title: 'Prepare stock and support', owner: 'ben', start: '2026-12-07', due: '2026-12-30' },
]

/**
 * status: todo | in_progress | blocked | done. Jira has no "blocked" category, so
 * blocked issues go to In Progress and are flagged; ImpactMesh also derives
 * "blocked" from an unresolved "is blocked by" link.
 * blocks: issues this one blocks (a Jira "Blocks" link).
 */
export const ISSUES = [
  // ── Get the online store ready (SALE-1) ──────────────────────────────────
  { key: 'SALE-4', title: 'Agree the discount with finance', type: 'Task', status: 'done', assignee: 'nina', epic: 'SALE-1',
    start: '2026-11-23', due: '2026-12-01', blocks: ['SALE-5'] },
  { key: 'SALE-5', title: 'Update sale prices in the online store', type: 'Task', status: 'blocked', assignee: 'dinesh', epic: 'SALE-1',
    start: '2026-12-03', due: '2026-12-11', blocks: ['SALE-6', 'SALE-11'],
    description: 'Waiting for Leo to send the final list of sale products.' },
  { key: 'SALE-6', title: 'Test checkout with sale prices', type: 'Task', status: 'todo', assignee: 'dinesh', epic: 'SALE-1',
    start: '2026-12-28', due: '2026-12-29', blocks: ['SALE-7', 'SALE-9'] },
  { key: 'SALE-7', title: 'Start the sale', type: 'Task', status: 'todo', assignee: 'grace', epic: 'SALE-1',
    start: '2027-01-01', due: '2027-01-01' },
  // ── Tell customers about the sale (SALE-2) ───────────────────────────────
  { key: 'SALE-8', title: 'Design the sale banners and email', type: 'Task', status: 'done', assignee: 'leo', epic: 'SALE-2',
    start: '2026-12-01', due: '2026-12-11', blocks: ['SALE-9'],
    description: 'Banners say 20% off everything on the sale list.' },
  { key: 'SALE-9', title: 'Send the sale email', type: 'Task', status: 'todo', assignee: 'leo', epic: 'SALE-2',
    start: '2026-12-31', due: '2026-12-31' },
  // ── Prepare stock and support (SALE-3) ───────────────────────────────────
  { key: 'SALE-10', title: 'Stock the best-selling products', type: 'Task', status: 'in_progress', assignee: 'ben', epic: 'SALE-3',
    start: '2026-12-07', due: '2026-12-30', blocks: ['SALE-7'],
    description: 'Ordered under DEC-02.' },
  { key: 'SALE-11', title: 'Train support on the sale rules', type: 'Task', status: 'todo', assignee: 'ben', epic: 'SALE-3',
    start: '2026-12-28', due: '2026-12-30', blocks: ['SALE-7'] },
]

/**
 * Confluence decision records. The title carries the DEC key (mapDecision's
 * decisionKey() reads it); `issues` are the Jira keys the page links to, which is
 * how ImpactMesh connects a decision to its execution and measures progress.
 * valuePerDay is printed on the page for people to copy into ImpactMesh — the app
 * never reads money from page text.
 */
export const DECISIONS = [
  { key: 'DEC-01', title: 'Give 20% off in the New Year Sale', owner: 'leo', approvedAt: '2026-12-01',
    text: 'Products on the final sale list get 20% off from 1 to 30 January 2027. Leo sends the final list of sale products so the online store can be updated.',
    issues: ['SALE-5'], valuePerDay: 3200,
    valueBasis: 'Lost profit $3,000 a day (30% of $10,000 extra sales) + $200 a day extra storage' },
  { key: 'DEC-02', title: 'Stock up on our 50 best-selling products', owner: 'ben', approvedAt: '2026-12-04',
    text: 'The warehouse orders extra stock of our 50 best-selling products so they don’t sell out during the sale. If best-sellers sell out, the sale earns less.',
    issues: ['SALE-10'], valuePerDay: 0, valueBasis: 'No daily value entered (the decision is on track)' },
  { key: 'DEC-03', title: 'Send no sale emails until checkout is tested', owner: 'leo', approvedAt: '2026-12-14',
    text: 'Marketing sends no sale emails until checkout has been tested with the sale prices, so no customer lands on a broken checkout.',
    issues: ['SALE-9'], valuePerDay: 0, valueBasis: 'Protects customers from a broken checkout (not counted in $)' },
]
