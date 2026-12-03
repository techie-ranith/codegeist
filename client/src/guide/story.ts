/**
 * A simple, real-world walkthrough of ImpactMesh: "The login upgrade is running late".
 * Every number is pulled from the deterministic engine, so the story always matches the screens.
 */
import { decisionsNow, interventionsNow, simulateNow } from '../services'
import { usd } from '../lib/format'

export type GuideStep = {
  id: string
  /** Screen name shown in the guide. */
  screen: string
  title: string
  /** Where this step happens. */
  href: string
  /** Plain-English explanation. */
  body: () => string[]
  /** What to look at on the screen. */
  lookFor: string[]
  /** Optional everyday analogy. */
  analogy?: string
}

const sim = () => simulateNow('e-auth', 14)
const calc = (cat: 'revenue' | 'cost' | 'benefit') => sim().calculations.find((c) => c.category === cat)

export const STORY_TITLE = 'The login upgrade is running late'

/** Where the story sits on the Impact Map: tile id, guide step index and a short live caption. */
export type MapStop = { node: string; step: number; short: string; caption: () => string }

export const MAP_STOPS: MapStop[] = [
  { node: 'goals', step: 0, short: 'Goal', caption: () => 'Goal: +$5M online sales' },
  { node: 'projects', step: 0, short: 'Projects', caption: () => 'Checkout ← gateway ← login' },
  { node: 'jira', step: 2, short: 'Blocker', caption: () => 'PLAT-104: no owner, 21 days' },
  {
    node: 'decisions',
    step: 3,
    short: 'Decision',
    caption: () => `DEC-07 stalled ${decisionsNow().find((d) => d.id === 'd-idp')?.daysSinceUpdate ?? 0} days`,
  },
  { node: 'risk', step: 4, short: 'What breaks', caption: () => `2-week slip hits ${sim().affected.length - 1} items` },
  { node: 'revenue', step: 5, short: 'Cost', caption: () => `Costs ${usd(sim().totals.total)}` },
  {
    node: 'engine',
    step: 6,
    short: 'Fix',
    caption: () => {
      const best = interventionsNow('e-auth', 14).find((i) => i.recommended)
      return best ? `Fix: ${best.title.toLowerCase()}, saves ${usd(best.avoided.result)}` : 'Fix: compare options'
    },
  },
]

export const STORY: GuideStep[] = [
  {
    id: 'big-picture',
    screen: 'Impact Map',
    title: '1 · Meet the company',
    href: '/dashboard?node=projects',
    analogy:
      'Think of opening a new restaurant. You can’t open the doors (launch online checkout) until the kitchen is installed (the new API gateway), and the kitchen can’t go in until the electrician finishes (the new login system). If the electrician is two weeks late, everything after them is late too — and every late day costs money.',
    body: () => [
      '“The Company” wants to grow online sales by $5M. To get there, Growth is building a new online checkout.',
      'The checkout can only launch after Platform finishes the new API gateway, and the gateway needs the new login system (“Auth Session Rewrite”) first.',
      'The Impact Map shows these connections. Each tile is part of the business; each line says what depends on what.',
    ],
    lookFor: [
      'Projects is selected — its lines light up to Decisions, Teams, Jira work and Risk.',
      'Red/amber floors mean “needs attention” / “watch”.',
      'Click any tile to see how it connects.',
    ],
  },
  {
    id: 'morning',
    screen: 'Home',
    title: '2 · Monday morning: something is wrong',
    href: '/home',
    body: () => [
      'You don’t have to go looking. Home ranks what needs attention this week.',
      `Card #1 says the critical path is fragile: the login epic has 23 open tickets and is blocked. ImpactMesh estimates ${usd(simulateNow('e-auth', 30).totals.total)} at risk if it slips a month.`,
    ],
    lookFor: ['The “Needs your attention” cards.', 'Click the calculator icon next to a $ figure to see exactly how it was computed.'],
  },
  {
    id: 'root-cause',
    screen: 'Boards',
    title: '3 · Find the real blocker',
    href: '/boards?team=all&issue=PLAT-104',
    body: () => [
      'Why is the login work stuck? Open the Jira ticket that blocks it: PLAT-104 “Okta tenant contract amendment”.',
      'It has had no owner for 21 days. It sits with Finance (a contract), while the people waiting on it are in Platform — so nobody noticed. This is a “hidden blocker”.',
    ],
    lookFor: ['The AI flag at the top of the drawer.', '“Blocks PLAT-101” and the small dependency graph.', 'Business impact: what each day of delay costs.'],
  },
  {
    id: 'decision',
    screen: 'DecisionOS',
    title: '4 · The decision behind it',
    href: '/dashboards/decisions/d-idp',
    body: () => {
      const d = decisionsNow().find((x) => x.id === 'd-idp')
      return [
        'The work exists because leadership approved a decision in Confluence: DEC-07 “Consolidate on a single identity provider”.',
        `Its owner hasn’t posted an update for ${d?.daysSinceUpdate} days. ${d?.deferred ? `That stall defers ${usd(d.deferred.result)} (${d.deferred.expression}).` : ''}`,
        'ImpactMesh recommends an escalation — but nothing is sent until a human approves it.',
      ]
    },
    lookFor: ['The decision text, tagged “AI-extracted”, with a link to the Confluence page.', 'The timeline from approval → tasks → milestone.', 'The escalation recommendation.'],
  },
  {
    id: 'what-breaks',
    screen: 'MissionControl',
    title: '5 · What breaks if it slips 2 weeks?',
    href: '/dashboards/mission-control?focus=e-auth',
    body: () => {
      const r = sim()
      return [
        `If the login work slips 14 days, the delay ripples to ${r.affected.length - 1} downstream items: API Gateway → Billing (checkout) → the $5M revenue goal.`,
        'Data Sync Jobs has 5 days of spare time (slack), so it only slips 9 days — ImpactMesh accounts for that.',
        'The dashed line to Onboarding is a link the AI suspects but nobody has confirmed yet.',
      ]
    },
    lookFor: ['Red tiles with “+14d” badges: the cascade.', 'The right panel lists everything affected, level by level.', 'Drag the slider to try other delays.'],
  },
  {
    id: 'cost',
    screen: 'Impact Simulator',
    title: '6 · What does it cost?',
    href: '/simulator?target=e-auth&days=14',
    body: () => {
      const r = sim()
      const lines = [calc('revenue'), calc('cost'), calc('benefit')].filter(Boolean).map((c) => `• ${c!.label}: ${c!.expression}`)
      return [
        `A two-week slip exposes ${usd(r.totals.total)}. No guesswork — it’s simple arithmetic on inputs the business owns:`,
        ...lines,
        'The AI only explains the result in plain English; it never makes up numbers.',
      ]
    },
    lookFor: ['The cascade animation in the graph.', 'The Financial exposure card and its “How is this calculated?” link.', 'Path confidence: how much relies on AI-inferred links.'],
  },
  {
    id: 'fix',
    screen: 'Impact Simulator',
    title: '7 · Pick a fix and approve it',
    href: '/simulator?target=e-auth&days=14',
    body: () => {
      const best = interventionsNow('e-auth', 14).find((i) => i.recommended)
      return [
        'Scroll to “Step 3 · Compare interventions”. ImpactMesh compares three options by days recovered, money saved, cost and risk.',
        best
          ? `Recommended: “${best.title}” — recovers ${best.daysRecovered} days and avoids ${usd(best.avoided.result)} at ${usd(best.cost.result)} cost.`
          : '',
        'Click Approve… to preview the exact Jira ticket. It is only created when you confirm — a human stays in the loop.',
      ].filter(Boolean)
    },
    lookFor: ['The “Recommended” card.', 'Approve… → the Jira preview → Confirm → a toast with the new ticket key.'],
  },
  {
    id: 'confirm-ai',
    screen: 'Admin',
    title: '8 · Teach it what’s true',
    href: '/admin?tab=relationships',
    body: () => [
      'Remember the dashed link to Onboarding? The AI found evidence (a ticket description and a design page) but needs a human to confirm.',
      'Accept it and it becomes a confirmed link; reject it and it never affects a simulation again.',
    ],
    lookFor: ['“Auth Session Rewrite → Onboarding Flow” with its evidence snippets.', 'Accept / Reject / Edit.'],
  },
  {
    id: 'share',
    screen: 'Reports',
    title: '9 · Tell leadership',
    href: '/reports/rep-auth',
    body: () => [
      'Finally, share the story. The report bundles the cascade, the costs with their formulas, and the options.',
      'Publishing to Confluence also needs your approval. That’s the whole loop: spot → understand → cost → act → share.',
    ],
    lookFor: ['Summary, exposure table and interventions.', 'Publish to Confluence → approval preview.'],
  },
]
