/**
 * A simple, real-world walkthrough of ImpactMesh: "The New Year Sale might start late".
 * Every number is pulled from the deterministic engine, so the story always matches the screens.
 */
import { briefNow, decisionsNow, interventionsNow, simulateNow } from '../services'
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

const TARGET = 'SALE-5'
const DAYS = 30
const sim = () => simulateNow(TARGET, DAYS)
const calc = (cat: 'revenue' | 'gross-profit' | 'cost') => sim().calculations.find((c) => c.category === cat)
const fix = () => interventionsNow(TARGET, DAYS).find((i) => i.recommended)
const discount = () => decisionsNow().find((d) => d.id === 'd-discount')

export const STORY_TITLE = 'The New Year Sale might start late'

/** Where the story sits on the Impact Map: tile id, guide step index and a short live caption. */
export type MapStop = { node: string; step: number; short: string; caption: () => string }

export const MAP_STOPS: MapStop[] = [
  { node: 'goals', step: 0, short: 'Goal', caption: () => 'Goal: start the sale on 1 Jan' },
  { node: 'projects', step: 0, short: 'Work', caption: () => 'Store prices → checkout test → sale' },
  { node: 'jira', step: 1, short: 'Blocker', caption: () => 'SALE-5: blocked, waiting on a list' },
  {
    node: 'decisions',
    step: 1,
    short: 'Decision',
    caption: () => `DEC-01: no update in ${discount()?.daysSinceUpdate ?? 0} days`,
  },
  { node: 'risk', step: 2, short: 'What breaks', caption: () => `A ${DAYS}-day delay hits ${sim().affected.length - 1} items` },
  { node: 'revenue', step: 2, short: 'Cost', caption: () => `Costs ${usd(sim().totals.total)}` },
  {
    node: 'engine',
    step: 3,
    short: 'Fix',
    caption: () => {
      const best = fix()
      return best ? `Fix: ${best.title.toLowerCase()}, saves ${usd(best.avoided.result)}` : 'Fix: compare options'
    },
  },
]

export const STORY: GuideStep[] = [
  {
    id: 'at-risk',
    screen: 'Executive Brief',
    title: '1 · The sale is at risk',
    href: '/home',
    analogy:
      'Think of a shop putting up “20% off” signs. Before the doors open, someone has to say which products are on sale. If that list never arrives, nobody can change the price tags, and the sale can’t start.',
    body: () => [
      'Our online shop runs a New Year Sale from 1 to 30 January 2027. Leadership approved a 20% discount on 1 December.',
      `The Executive Brief puts it in one line: ${briefNow().headline.split('. ')[0]}.`,
    ],
    lookFor: ['The headline at the top.', 'The three big numbers.', 'The goal lights at the bottom: the sale start is red.'],
  },
  {
    id: 'why',
    screen: 'Decision',
    title: '2 · Why: the product list was never sent',
    href: '/dashboards/decisions/d-discount',
    body: () => {
      const d = discount()
      return [
        'The discount was approved as DEC-01 “Give 20% off in the New Year Sale”. Leo owns it.',
        `Leo still hasn’t sent the final list of sale products. There has been no update in ${d?.daysSinceUpdate ?? 0} days.`,
        'Without the list, Dinesh can’t update the prices in the online store (SALE-5). That blocks the checkout test, the sale email and the sale start.',
      ]
    },
    lookFor: ['The decision text and the link to its Confluence page.', 'The timeline: approved → tasks → sale start.', 'SALE-5, blocked.'],
  },
  {
    id: 'cost',
    screen: 'Impact Simulator',
    title: `3 · What a ${DAYS}-day delay costs`,
    href: `/simulator?target=${TARGET}&days=${DAYS}`,
    body: () => {
      const r = sim()
      const lines = [calc('revenue'), calc('gross-profit'), calc('cost')]
        .filter(Boolean)
        .map((c) => `• ${c!.label}: ${c!.expression}`)
      return [
        `If the store prices go in ${DAYS} days late, the delay reaches ${r.affected.length - 1} other items, including the sale start and both sale goals.`,
        'It is simple arithmetic on inputs the business owns:',
        ...lines,
        `Total exposure: ${usd(r.totals.total)}.`,
      ]
    },
    lookFor: ['The chain lighting up in the graph.', 'The money card and its “How is this calculated?” link.', 'Drag the slider to try other delays.'],
  },
  {
    id: 'fix',
    screen: 'Executive Brief',
    title: '4 · Approve the fix',
    href: '/home',
    body: () => {
      const best = fix()
      return [
        best
          ? `ImpactMesh recommends: “${best.title}”. ${best.description} It wins back ${best.daysRecovered} days and avoids ${usd(best.avoided.result)}, at ${usd(best.cost.result)} cost.`
          : 'ImpactMesh compares the options by days won back, money saved, cost and risk.',
        'Click Approve to see the exact Jira task first. Nothing is created until you confirm.',
      ]
    },
    lookFor: ['The green “What we recommend” card.', 'Approve → the Jira preview → Confirm.'],
  },
]
