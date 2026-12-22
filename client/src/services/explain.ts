/**
 * Explanations and the Ask assistant. The wording is templated, but every number is
 * taken from the deterministic engine; the AI layer only explains, it never computes.
 *
 * In the Forge build `ask()` runs in a resolver against the tenant's stored data,
 * and the ImpactMesh Rovo agent calls the same functions through its actions, so
 * Ask and Rovo give identical figures for the same question.
 */
import { usd } from '../lib/format'
import type { Calculation, EvaluatedIntervention, SimulationResult } from '../lib/impact'
import { getState } from './store.core'
import {
  briefNow,
  decisionsNow,
  deferredSummaryNow,
  goalsNow,
  hiddenBlockersNow,
  interventionsNow,
  issuesNow,
  listPeople,
  describeNode,
  getPerson,
  getTeam,
  graphSnapshot,
  personName,
  getRemote,
  resolveTarget,
  simulateNow,
  simulationTargetsNow,
  type BriefGoal,
  type EntityRef,
} from './index'
import type { Person } from '../data/types'

export type Citation = {
  edgeId: string
  from: string
  to: string
  label: string
  source: 'jira' | 'confluence' | 'ai-inferred'
  inferred: boolean
}

export type Explanation = { headline: string; paragraphs: string[]; citations: Citation[] }

function edgeCitation(edgeId: string): Citation | undefined {
  const e = graphSnapshot().edges.find((x) => x.id === edgeId)
  if (!e) return undefined
  const from = describeNode(e.from)
  const to = describeNode(e.to)
  return {
    edgeId,
    from: from?.ref ?? from?.label ?? e.from,
    to: to?.label ?? e.to,
    label: e.label,
    source: e.source,
    inferred: e.source === 'ai-inferred' && !e.confirmed,
  }
}

/** Ids from the target to `id`, following the BFS parent pointers. */
export function pathTo(result: SimulationResult, id: string): string[] {
  const byId = new Map(result.affected.map((a) => [a.id, a]))
  const path: string[] = []
  let cur = byId.get(id)
  while (cur) {
    path.unshift(cur.id)
    cur = cur.viaFrom ? byId.get(cur.viaFrom) : undefined
  }
  return path
}

export function explainSimulation(result: SimulationResult): Explanation {
  const target = describeNode(result.targetId)
  const name = target?.label ?? result.targetId
  const downstream = result.affected.filter((a) => a.depth > 0)
  const maxDepth = Math.max(0, ...result.affected.map((a) => a.depth))
  const paragraphs: string[] = []

  if (!downstream.length) {
    paragraphs.push(
      `${name} has no downstream dependencies that would absorb a ${result.delayDays}-day slip${
        result.absorbed.length ? ', because slack on the next items absorbs it' : ''
      }.`,
    )
  } else {
    const goals = downstream.map((a) => describeNode(a.id)).filter((r): r is EntityRef => r?.type === 'goal')
    paragraphs.push(
      `If ${name} slips ${result.delayDays} days, the delay reaches ${downstream.length} downstream item${
        downstream.length === 1 ? '' : 's'
      } across ${maxDepth} level${maxDepth === 1 ? '' : 's'}${
        goals.length ? `, including the goal${goals.length > 1 ? 's' : ''} ${goals.map((g) => `“${g.label}”`).join(' and ')}` : ''
      }.`,
    )
  }

  const top = [...result.calculations].filter((c) => c.category !== 'gross-profit').sort((a, b) => b.result - a.result)[0]
  if (top) {
    const path = top.entityId ? pathTo(result, top.entityId) : []
    const names = path.map((id) => describeNode(id)?.label ?? id)
    paragraphs.push(
      `The largest exposure is ${top.label.charAt(0).toLowerCase()}${top.label.slice(1)}: ${top.expression}.${
        names.length > 1 ? ` It travels ${names.join(' → ')}.` : ''
      }`,
    )
  }

  for (const a of result.absorbed.slice(0, 2)) {
    const ref = describeNode(a.id)
    paragraphs.push(`${ref?.label ?? a.id} has ${a.slackDays} days of slack, so it absorbs the ${a.incomingDays}-day slip that reaches it.`)
  }
  const partial = result.affected.filter((a) => a.depth > 0 && a.delayDays < result.delayDays)
  for (const a of partial.slice(0, 2)) {
    const ref = describeNode(a.id)
    paragraphs.push(`${ref?.label ?? a.id} receives ${a.delayDays} of the ${result.delayDays} days after its slack is used.`)
  }

  const citations = result.pathEdgeIds.map(edgeCitation).filter((c): c is Citation => Boolean(c))
  const inferred = citations.filter((c) => c.inferred)
  if (inferred.length) {
    paragraphs.push(
      `${inferred.length} of ${citations.length} links on this path are AI-inferred (${inferred
        .map((c) => `${c.from} → ${c.to}`)
        .join('; ')}). Confirming them in Admin → Relationship review raises confidence; excluding them changes the result.`,
    )
  }

  return {
    headline: top ? `${usd(result.totals.total)} exposure from a ${result.delayDays}-day slip of ${name}` : `${name}: no financial exposure`,
    paragraphs,
    citations,
  }
}

// ── Ask (conversational assistant over the engine) ─────────────────────────

export type AskSource = { kind: 'jira' | 'confluence' | 'goal'; label: string; href: string }

/** A goal as the chat shows it: a traffic light, a status line and what a slip would cost. */
export type AskGoal = Pick<BriefGoal, 'id' | 'title' | 'health' | 'status' | 'ownerName' | 'exposure'>

/**
 * The parts of an answer that the chat renders as components, in order, under the
 * text. Plain data, so the Forge resolver can return it; the client picks the
 * component for each `type`.
 */
export type AskBlock =
  /** A headline money figure with its formula. */
  | { type: 'figure'; label: string; value: number; calculations: Calculation[]; note?: string }
  /** The delay cascade in the answer's `sim`: what it costs and what it reaches. */
  | { type: 'impact' }
  /** Costed recovery options for a slip; each can be approved into Jira. */
  | { type: 'options'; targetId: string; days: number; items: EvaluatedIntervention[] }
  /** Who someone is and what is on their plate. */
  | { type: 'person'; person: Person; decisions: number; open: number; blocked: number; deferred: number }
  /** Goals as traffic lights. */
  | { type: 'goals'; items: AskGoal[] }
  /** The linked rows in the answer's `list`. */
  | { type: 'list' }

/**
 * What the conversation is about after an answer. The caller passes it back with the
 * next question, so a follow-up ("what about 30 days?", "who owns it?", "what should
 * we do about it?") has a subject, the way it would with a person.
 */
export type AskFocus = { targetId?: string; days?: number; personId?: string }

export type AskAnswer = {
  id: string
  prompt: string
  paragraphs: string[]
  sim?: { targetId: string; days: number; result: SimulationResult }
  graphIds?: string[]
  list?: { label: string; meta: string; value?: string; href: string }[]
  sources: AskSource[]
  simulatorHref?: string
  /** 'chat' for greetings, thanks, help and clarifying questions: no figures to show. */
  kind?: 'chat'
  /** The subject to carry into the next question. */
  focus?: AskFocus
  /** Natural next questions, shown as chips under the answer. */
  suggestions?: string[]
  /** Components to show under the text. answerPrompt always fills this in. */
  blocks?: AskBlock[]
}

export const SUGGESTED_PROMPTS = ['Why might the sale start late?', 'What does each day of delay cost?', 'What should we do first?']

function simAnswer(prompt: string, targetId: string, days: number, extraSources: AskSource[]): AskAnswer {
  const result = simulateNow(targetId, days)
  const ex = explainSimulation(result)
  const sources: AskSource[] = [
    ...extraSources,
    ...ex.citations
      .filter((c) => c.source !== 'ai-inferred')
      .slice(0, 3)
      .map<AskSource>((c) => ({
        kind: c.source === 'confluence' ? 'confluence' : 'jira',
        label: `${c.from} → ${c.to}`,
        href: '/dashboards/mission-control',
      })),
  ]
  // Lead with the figure, as a person would; the paragraphs explain where it comes from.
  const lead = result.totals.total ? [`A ${days}-day slip of ${targetLabel(targetId)} puts ${usd(result.totals.total)} at risk.`] : []
  return {
    id: `${Date.now()}`,
    prompt,
    paragraphs: [...lead, ...ex.paragraphs],
    sim: { targetId, days, result },
    graphIds: result.affected.filter((a) => !/^[A-Z]+-\d+$/.test(a.id)).map((a) => a.id),
    sources,
    simulatorHref: `/simulator?target=${targetId}&days=${days}`,
    focus: { targetId, days },
  }
}

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fourteen: 14, twenty: 20, thirty: 30,
}
/** "3 days", "2wk", "two weeks", "a month", "a fortnight". A number word needs a space after it, so "ad" isn't a day. */
const DAYS_RE = new RegExp(`\\b(?:(\\d+)\\s*-?\\s*|(${Object.keys(NUMBER_WORDS).join('|')})[\\s-]+)(days?|d|weeks?|wks?|months?|mos?|fortnights?)\\b`, 'i')

function parseDays(prompt: string, fallback: number): number {
  const m = prompt.match(DAYS_RE)
  if (!m) return fallback
  const n = m[1] ? Number(m[1]) : NUMBER_WORDS[m[2].toLowerCase()]
  const unit = m[3].toLowerCase()
  const days = unit.startsWith('f') ? n * 14 : unit.startsWith('w') ? n * 7 : unit.startsWith('mo') ? n * 30 : n
  return Math.min(365, Math.max(1, days))
}

/** Words that ask for the overall picture rather than one item. */
const OVERVIEW = /\b(brief|summary|summari[sz]e|overview|status|how are we|how is it going|how('|’)?s it going|what should|recommend|priorit|focus|next step|worr|biggest|top risk|at risk|value at risk|health)\b/
const MONEY = /\b(cost|money|dollars?|exposure|spend|loss|lose|\$)/
const BLOCKED = /\b(block(ed|er|ers|ing)?|stuck|waiting on|bottleneck)\b/
const GOALS = /\b(goals?|okrs?|objectives?|outcomes?)\b/
/** "Why is X late?" — asks for the root cause rather than a cost. */
const WHY_LATE = /\b(why|cause|reason)\b.*\b(late|delay(ed)?|slip(ping)?|behind|at risk|start)\b/
/** "What does each day cost?" — the cost of a single day of delay. */
const PER_DAY = /\b(each|every|per|one|a single)\s+day\b|\bdaily\b|\ba day\b/

function overviewAnswer(prompt: string, preface?: string): AskAnswer {
  const b = briefNow()
  const r = b.recommendation
  return {
    id: `${Date.now()}`,
    prompt,
    paragraphs: [
      ...(preface ? [preface] : []),
      b.headline,
      ...(r
        ? [
            `Recommended: ${r.title}. ${r.description} It recovers ${r.daysRecovered} of ${r.slipDays} days and avoids ${usd(r.avoided.result)} of loss, for ${
              r.cost.result ? usd(r.cost.result) : 'no extra spend'
            } (${r.risk} risk).`,
          ]
        : []),
      `${b.goalsOnTrack} of ${b.goals.length} strategic goals are on track, and ${b.stalled.count} decisions are stalled ${b.stalled.threshold}+ days, deferring ${usd(b.stalled.total)}.`,
    ],
    list: b.goals.map((g) => ({
      label: g.title,
      meta: `${g.status} · ${g.progressPct}% done · ${g.ownerName}`,
      value: usd(g.exposure.total),
      href: `/explore?id=${g.id}`,
    })),
    sources: b.topRisk ? [{ kind: b.topRisk.kind === 'decision' ? 'confluence' : 'jira', label: `${b.topRisk.ref ?? ''} ${b.topRisk.label}`.trim(), href: b.topRisk.href }] : [],
    ...(r ? { simulatorHref: `/simulator?target=${r.targetId}&days=${r.slipDays}`, focus: { targetId: r.targetId, days: r.slipDays } } : {}),
    blocks: [
      { type: 'figure', label: 'Value at risk', value: b.valueAtRisk.total, calculations: b.valueAtRisk.calculations, note: b.valueAtRisk.note },
      ...(r ? [{ type: 'options' as const, targetId: r.targetId, days: r.slipDays, items: [r] }] : []),
      { type: 'goals', items: b.goals },
    ],
  }
}

/** First names that are also everyday words only count when the full name is used. */
const AMBIGUOUS_NAMES = new Set<string>()

/** The person named in the (lower-cased) prompt, by full name or an unambiguous first name. */
function findPerson(p: string): Person | undefined {
  return listPeople().find((x) => {
    const first = x.name.split(' ')[0].toLowerCase()
    // A first name that is also an everyday word ("dev") only counts as the full name.
    const firstOk = first.length > 2 && !AMBIGUOUS_NAMES.has(first) && new RegExp(`\\b${first}\\b`).test(p)
    return firstOk || p.includes(x.name.toLowerCase())
  })
}

function personAnswer(prompt: string, person: Person, preface?: string): AskAnswer {
  const owned = decisionsNow().filter((d) => d.ownerId === person.id)
  const escalated = decisionsNow().filter((d) => d.deferred && d.escalation?.to === person.id)
  const open = issuesNow().filter((i) => i.assigneeId === person.id && i.status !== 'done')
  const blocked = open.filter((i) => i.status === 'blocked')
  const deferred = owned.reduce((s, d) => s + (d.deferred?.result ?? 0), 0)
  return {
    id: `${Date.now()}`,
    prompt,
    paragraphs: [
      ...(preface ? [preface] : []),
      `${person.name} (${person.role}) owns ${owned.length} decision${owned.length === 1 ? '' : 's'} and has ${open.length} open Jira item${open.length === 1 ? '' : 's'}, ${blocked.length} of them blocked.`,
      deferred
        ? `Their stalled decisions defer ${usd(deferred)} of value (days stalled × value per day).`
        : 'None of their decisions is stalled, so they defer no value right now.',
      ...(escalated.length ? [`${escalated.length} stalled decision${escalated.length === 1 ? ' is' : 's are'} escalated to them: ${escalated.map((d) => d.key).join(', ')}.`] : []),
    ],
    list: [
      ...owned.map((d) => ({
        label: `${d.key} ${d.title}`,
        meta: `decision · ${d.status.replace('_', ' ')} · ${d.daysSinceUpdate} days since update`,
        value: d.deferred ? usd(d.deferred.result) : undefined,
        href: `/dashboards/decisions/${d.id}`,
      })),
      ...open.slice(0, 8).map((i) => ({ label: `${i.key} ${i.title}`, meta: `Jira · ${i.status.replace('_', ' ')}`, href: `/boards?issue=${i.key}` })),
    ],
    sources: owned.slice(0, 3).map((d) => ({ kind: 'confluence' as const, label: d.confluencePage.title, href: `/dashboards/decisions/${d.id}` })),
    focus: { personId: person.id },
    blocks: [{ type: 'person', person, decisions: owned.length, open: open.length, blocked: blocked.length, deferred }, { type: 'list' }],
  }
}

function blockedAnswer(prompt: string): AskAnswer {
  const hidden = hiddenBlockersNow().sort((a, b) => b.age - a.age)
  const critical = issuesNow().filter((i) => i.critical && i.status === 'blocked')
  return {
    id: `${Date.now()}`,
    prompt,
    paragraphs: [
      `${critical.length} critical-path item${critical.length === 1 ? ' is' : 's are'} blocked right now, and ${hidden.length} cross-team block${hidden.length === 1 ? '' : 's'} ${hidden.length === 1 ? 'has' : 'have'} been found.`,
      ...(hidden[0]
        ? [`The oldest is ${hidden[0].blocker.key} blocking ${hidden[0].blocked.key} for ${hidden[0].age} days${hidden[0].ownerId ? ` (owner ${personName(hidden[0].ownerId)})` : ', and nobody owns it'}.`]
        : []),
    ],
    list: hidden.slice(0, 8).map((h) => ({
      label: `${h.blocker.key} → ${h.blocked.key}`,
      meta: `${h.age} days · ${h.ownerId ? personName(h.ownerId) : 'Unowned'}${h.impactedGoals.length ? ` · affects ${h.impactedGoals.map((g) => g.label).join(', ')}` : ''}`,
      href: `/dashboards/mission-control?focus=${h.blocker.key}`,
    })),
    sources: [{ kind: 'jira', label: 'Dependencies', href: '/dashboards/mission-control' }],
    ...(hidden[0] ? { simulatorHref: `/simulator?target=${hidden[0].blocker.key}&days=14`, focus: { targetId: hidden[0].blocker.key, days: 14 } } : {}),
  }
}

function goalsAnswer(prompt: string): AskAnswer {
  const goals = goalsNow()
  const label = { healthy: 'on track', watch: 'slipping', attention: 'at risk', info: 'monitoring' } as const
  return {
    id: `${Date.now()}`,
    prompt,
    paragraphs: [
      goals.map((g) => `${g.title} is ${label[g.health]} at ${g.progressPct}%`).join('; ') + '.',
      `The figure next to each goal is what a 30-day slip of the work behind it would cost.`,
    ],
    list: goals.map((g) => ({
      label: g.title,
      meta: `${label[g.health]} · ${g.progressPct}% · owner ${g.owner?.name ?? 'unassigned'}`,
      value: usd(g.exposure.total),
      href: `/explore?id=${g.id}`,
    })),
    sources: goals.map((g) => ({ kind: 'goal' as const, label: g.title, href: `/explore?id=${g.id}` })),
    blocks: [
      {
        type: 'goals',
        items: goals.map((g) => ({
          id: g.id,
          title: g.title,
          health: g.health,
          status: `${label[g.health].charAt(0).toUpperCase()}${label[g.health].slice(1)} at ${g.progressPct}%`,
          ownerName: g.owner?.name ?? 'Unassigned',
          exposure: g.exposure,
        })),
      },
    ],
  }
}

/** The biggest single cause and the chain behind it, in plain words. */
function causeAnswer(prompt: string): AskAnswer {
  const b = briefNow()
  const top = b.topRisk
  if (!top) return overviewAnswer(prompt)
  const r = b.recommendation
  const sim = simulateNow(top.targetId, 1)
  const goals = sim.affected.map((a) => describeNode(a.id)).filter((x): x is EntityRef => x?.type === 'goal')
  const chain = sim.affected
    .filter((a) => a.depth > 0 && /^[A-Z][A-Z0-9]*-\d+$/.test(a.id))
    .map((a) => describeNode(a.id))
    .filter((x): x is EntityRef => Boolean(x))
  const w = top.waitingOn
  return {
    id: `${Date.now()}`,
    prompt,
    paragraphs: [
      `The biggest single cause is ${top.ref ? `${top.ref} ` : ''}“${top.label}”${top.ownerName ? ` (${top.ownerName})` : ''}.${
        w ? ` It is waiting on ${w.key} “${w.title}”: ${w.ownerName} hasn’t posted an update in ${w.daysSinceUpdate} days.` : ''
      }`,
      ...(chain.length ? [`Until it moves, these can’t finish either: ${chain.map((c) => `${c.ref} ${c.label}`).join(', ')}.`] : []),
      ...(goals.length ? [`Any delay there reaches the goal${goals.length === 1 ? '' : 's'} ${goals.map((g) => `“${g.label}”`).join(', ')}.`] : []),
      ...(r ? [`What to do first: ${r.title}. ${r.description}`] : []),
    ],
    list: [
      ...(w ? [{ label: `${w.key} ${w.title}`, meta: `decision · owner ${w.ownerName} · ${w.daysSinceUpdate} days without an update`, href: `/dashboards/decisions/${w.id}` }] : []),
      { label: `${top.ref ? `${top.ref} ` : ''}${top.label}`, meta: `blocked · owner ${top.ownerName}`, value: usd(top.value), href: top.href },
      ...chain.slice(0, 6).map((c) => ({ label: `${c.ref} ${c.label}`, meta: 'waits on it', href: c.href })),
    ],
    sources: [
      ...(w ? [{ kind: 'confluence' as const, label: `${w.key} ${w.title}`, href: `/dashboards/decisions/${w.id}` }] : []),
      { kind: 'jira' as const, label: `${top.ref ?? ''} ${top.label}`.trim(), href: top.href },
    ],
    simulatorHref: `/simulator?target=${top.targetId}&days=30`,
    focus: { targetId: top.targetId, days: 30 },
  }
}

/** What one day of delay to the biggest cause costs, line by line. */
function perDayAnswer(prompt: string): AskAnswer {
  const top = briefNow().topRisk
  const targetId = top?.targetId
  if (!targetId) return overviewAnswer(prompt)
  const one = simulateNow(targetId, 1)
  const thirty = simulateNow(targetId, 30)
  const name = describeNode(targetId)
  const label = name ? `${name.ref ? `${name.ref} ` : ''}“${name.label}”` : targetId
  return {
    id: `${Date.now()}`,
    prompt,
    paragraphs: [
      `Each day ${label} is late costs ${usd(one.totals.total)}, from the business’s own inputs:`,
      ...one.calculations.map((c) => `${c.label}: ${c.expression}.`),
      `Over 30 days that adds up to ${usd(thirty.totals.total)}.`,
    ],
    list: one.calculations.map((c) => ({ label: c.label, meta: c.category.replace('-', ' '), value: usd(c.result), href: '/dashboards/impact-chain' })),
    sources: [{ kind: 'jira', label: name?.ref ? `${name.ref} ${name.label}` : String(targetId), href: name?.href ?? '/boards' }],
    simulatorHref: `/simulator?target=${targetId}&days=1`,
    focus: { targetId, days: 1 },
    blocks: [{ type: 'figure', label: 'Cost of one day late', value: one.totals.total, calculations: one.calculations }],
  }
}

// ── Conversation: small talk, follow-ups, clarifying questions ─────────────

const GREETING = /^(hi|hello|hey|hiya|howdy|yo|greetings|good (morning|afternoon|evening|day))\b[\s,!.]*(there|all|team|everyone|impactmesh|analyst)?[\s,!.]*/
const HOW_ARE_YOU = /^(how are you|how are you doing|how’s it going with you|how's it going with you|you ok|are you there)\b/
const THANKS = /^(thanks|thank you|thx|ty|cheers|great|perfect|nice|awesome|cool|got it|ok|okay|good|understood|makes sense)\b/
const BYE = /^(bye|goodbye|see you|see ya|that’s all|that's all|that is all|nothing else|no thanks)\b/
const HELP = /\b(help|what can you do|what do you do|what can i ask|who are you|what are you|how do(es)? (this|it|you) work|how do i use)\b/
/** A follow-up that leans on the previous answer instead of naming its subject. */
const REFERS_BACK = /\b(it|its|it’s|it's|that|this|them|those|these|they|same)\b|^(and|also|so|then|what about|how about)\b/
const PERSON_PRONOUN = /\b(he|she|him|her|his|hers|they|them|their)\b/
/** "What should we do about it?" — asks for recovery options. */
const FIX = /\b(what (should|can|could|do) (we|i) do|how (do|can|could|should) (we|i) (fix|recover|speed|avoid|prevent|stop|handle|mitigate)|fix|recover|mitigat\w*|options?|interventions?|speed (it )?up|catch up|make up)\b/
/** "Who owns it?" */
const WHO = /\bwho(se|m)?\b|\bowner\b|\bassigned\b|\bresponsible\b/
/** Words that name a topic of their own, so the question isn't a follow-up. */
const TOPIC = /\b(decisions?|stall\w*|goals?|okrs?|teams?|capacity|blocked|blockers?|stuck|brief|summary|overview)\b/

/** "SALE-5 “Update sale prices”" for a simulation target or graph id. */
function targetLabel(targetId: string): string {
  const t = simulationTargetsNow().find((x) => x.id === targetId)
  if (t) return t.kind === 'dependency' ? `the dependency ${t.label}` : `${t.ref ? `${t.ref} ` : ''}“${t.label}”`
  const n = describeNode(targetId)
  return n ? `${n.ref ? `${n.ref} ` : ''}“${n.label}”` : targetId
}

function isKnownTarget(targetId: string): boolean {
  return simulationTargetsNow().some((t) => t.id === targetId) || Boolean(describeNode(resolveTarget(targetId)))
}

/** Drops anything in a caller-supplied focus that doesn't exist in this workspace. */
function cleanFocus(f: AskFocus | undefined): AskFocus {
  if (!f) return {}
  const out: AskFocus = {}
  if (typeof f.targetId === 'string' && isKnownTarget(f.targetId)) out.targetId = f.targetId
  if (Number.isInteger(f.days) && f.days! >= 1 && f.days! <= 365) out.days = f.days
  if (typeof f.personId === 'string' && getPerson(f.personId)) out.personId = f.personId
  return out
}

function chat(prompt: string, paragraphs: string[], focus?: AskFocus): AskAnswer {
  return { id: `${Date.now()}`, prompt, paragraphs, sources: [], kind: 'chat', ...(focus ? { focus } : {}) }
}

/** Real keys and names from this workspace, for "for example …". */
function examples(): string {
  const top = briefNow().topRisk
  const decision = decisionsNow().find((d) => d.deferred) ?? decisionsNow()[0]
  const person = listPeople()[0]
  return [top?.ref, decision?.key, person?.name.split(' ')[0]]
    .filter(Boolean)
    .map((x) => `“${x}”`)
    .join(', ')
}

function smallTalk(prompt: string, p: string, ctx: AskFocus): AskAnswer | null {
  const t = p.replace(/[!?.,\s]+$/g, '').trim()
  const words = t.split(/\s+/).filter(Boolean).length
  if (!t || (GREETING.test(t) && !t.replace(GREETING, '').trim())) {
    return chat(prompt, ['Hi! I’m the Impact Analyst. I can tell you why work is late, what a delay costs, who owns what and what to do about it. What would you like to look at?'], ctx)
  }
  if (HOW_ARE_YOU.test(t)) return chat(prompt, ['All good, thanks for asking. What would you like to look at?'], ctx)
  if (BYE.test(t) && words <= 5) return chat(prompt, ['Bye for now. I’m here whenever you need another figure.'], ctx)
  if (THANKS.test(t) && words <= 4) {
    return chat(prompt, [ctx.targetId ? `You’re welcome. Anything else on ${targetLabel(ctx.targetId)}, or something else?` : 'You’re welcome. Anything else?'], ctx)
  }
  if (HELP.test(t)) {
    return chat(
      prompt,
      [
        'I’m the ImpactMesh Impact Analyst. I read your Jira work, Confluence decisions and goals, and every figure I give comes from the ImpactMesh engine, with its formula.',
        `You can ask why something is late, what a delay would cost, what we can do about it, who owns what, which decisions are stalled, what is blocked, and how the goals are tracking. Name a ticket, decision or person (for example ${examples()}), and follow up naturally: “what about 30 days?”, “who owns it?”.`,
      ],
      ctx,
    )
  }
  return null
}

/** The deterministic recovery options for a slip, best first. */
function interventionsAnswer(prompt: string, targetId: string, days: number): AskAnswer {
  const name = targetLabel(targetId)
  const opts = interventionsNow(targetId, days)
  const href = `/simulator?target=${targetId}&days=${days}`
  if (!opts.length) {
    return {
      ...chat(prompt, [`I don’t have any recovery options for a ${days}-day slip of ${name}: nothing downstream loses value from it.`], { targetId, days }),
      kind: undefined,
      simulatorHref: href,
    }
  }
  const best = opts.find((o) => o.recommended) ?? opts[0]
  return {
    id: `${Date.now()}`,
    prompt,
    paragraphs: [
      `For a ${days}-day slip of ${name}, I’d ${best.title.charAt(0).toLowerCase()}${best.title.slice(1)}. ${best.description}`,
      `It recovers ${best.daysRecovered} of ${days} days and avoids ${usd(best.avoided.result)} of loss (${best.avoided.expression}), for ${
        best.cost.result ? usd(best.cost.result) : 'no extra spend'
      } (${best.risk} risk: ${best.riskNote.charAt(0).toLowerCase()}${best.riskNote.slice(1).replace(/\.$/, '')}).`,
      ...(opts.length > 1 ? [`There ${opts.length === 2 ? 'is 1 other option' : `are ${opts.length - 1} other options`}. Approving one drafts its Jira issue; nothing is created until you confirm.`] : []),
    ],
    list: opts.map((o) => ({
      label: `${o.recommended ? '★ ' : ''}${o.title}`,
      meta: `recovers ${o.daysRecovered} d · ${o.cost.result ? `costs ${usd(o.cost.result)}` : 'no extra spend'} · ${o.risk} risk`,
      value: usd(o.avoided.result),
      href,
    })),
    sources: [],
    simulatorHref: href,
    focus: { targetId, days },
    blocks: [{ type: 'options', targetId, days, items: opts }],
  }
}

/** Who owns the target, then what else is on their plate. */
function ownerAnswer(prompt: string, targetId: string, days: number | undefined): AskAnswer {
  const id = resolveTarget(targetId)
  const decision = getState().decisions.find((d) => d.id === id)
  const ownerId = decision ? decision.ownerId : describeNode(id)?.ownerId
  const owner = getPerson(ownerId)
  const name = targetLabel(targetId)
  if (!owner) {
    return chat(prompt, [`${name} has no owner recorded in Jira or Confluence. That on its own is worth fixing: nobody is accountable for moving it.`], { targetId, days })
  }
  const a = personAnswer(prompt, owner, `${name} is owned by ${owner.name}, ${owner.role}.`)
  return { ...a, focus: { targetId, days, personId: owner.id } }
}

/** Suggested next questions, phrased so they work as follow-ups to this answer. */
function suggestionsFor(a: AskAnswer): string[] {
  const f = a.focus ?? {}
  if (f.targetId) {
    const d = f.days ?? 14
    return [d >= 30 ? 'What if it slips 7 days?' : 'What if it slips 30 days?', 'What should we do about it?', 'Who owns it?']
  }
  if (f.personId) return ['What is blocked right now?', 'Which decisions are stalling?', 'Give me this week’s executive brief']
  return [...SUGGESTED_PROMPTS]
}

/**
 * Answers a question from the deterministic engine, conversationally. The wording is
 * templated and every figure comes from the engine. Pass the previous answer's
 * `focus` so follow-ups ("what about 30 days?", "who owns it?") know their subject.
 * Greetings, thanks and "what can you do" get a short reply; a question it can't
 * place gets a clarifying question instead of a data dump.
 */
export function answerPrompt(prompt: string, focus?: AskFocus): AskAnswer {
  const ctx = cleanFocus(focus)
  const a = route(prompt, ctx)
  const asked = prompt.trim().toLowerCase()
  const blocks: AskBlock[] = a.blocks ?? [...(a.sim ? [{ type: 'impact' as const }] : []), ...(a.list?.length ? [{ type: 'list' as const }] : [])]
  return { ...a, blocks, suggestions: suggestionsFor(a).filter((s) => s.toLowerCase() !== asked) }
}

function route(prompt: string, ctx: AskFocus): AskAnswer {
  const lower = prompt.toLowerCase().trim()
  const s = getState()

  const chatty = smallTalk(prompt, lower, ctx)
  if (chatty) return chatty

  // "Hi, why might the sale start late?" — answer the question, not the greeting.
  const p = lower.replace(GREETING, '').trim() || lower
  const words = p.split(/\s+/).filter(Boolean).length
  const named = findPerson(p)

  // The subject: a target named outright, or the previous answer's for a follow-up.
  const explicit = findTarget(prompt).find((t) => t.score >= 400)
  const followUp = !explicit && !named && !TOPIC.test(p) && (REFERS_BACK.test(p) || ((words <= 3 || (DAYS_RE.test(p) && words <= 6)) && !OVERVIEW.test(p)))
  const subject = explicit?.id ?? (followUp ? ctx.targetId : undefined)

  // "What is he blocked on?" after an answer about a person.
  if (!named && !explicit && ctx.personId && (/\b(he|she|him|her|his|hers)\b/.test(p) || (!ctx.targetId && PERSON_PRONOUN.test(p)))) {
    return personAnswer(prompt, getPerson(ctx.personId)!)
  }

  if (subject && !named && !TOPIC.test(p)) {
    const days = PER_DAY.test(p) ? 1 : parseDays(p, explicit ? 14 : (ctx.days ?? 14))
    if (FIX.test(p)) return interventionsAnswer(prompt, subject, days)
    if (WHO.test(p)) return ownerAnswer(prompt, subject, days)
    if (!explicit) return simAnswer(prompt, subject, days, [])
  }

  if (WHY_LATE.test(p)) return causeAnswer(prompt)
  if (PER_DAY.test(p) && MONEY.test(p)) return perDayAnswer(prompt)

  if (named) return personAnswer(prompt, named)

  if (p.includes('decision') || p.includes('stall')) {
    const summary = deferredSummaryNow()
    const stalled = decisionsNow()
      .filter((d) => d.deferred)
      .sort((a, b) => b.deferred!.result - a.deferred!.result)
    if (!stalled.length) {
      return {
        id: `${Date.now()}`,
        prompt,
        paragraphs: [`No approved decision has gone ${summary.threshold}+ days without an owner update, so nothing is deferring value right now.`],
        sources: [],
      }
    }
    return {
      id: `${Date.now()}`,
      prompt,
      paragraphs: [
        `${summary.count} approved decision${summary.count === 1 ? ' has' : 's have'} had no owner update for ${summary.threshold}+ days. ${summary.count === 1 ? 'It defers' : 'Together they defer'} ${usd(summary.total)} of value (days stalled × value per day, from each decision’s business inputs).`,
        `The largest is ${stalled[0].key} “${stalled[0].title}”, owned by ${personName(stalled[0].ownerId)}: ${stalled[0].deferred!.expression}.`,
        `${stalled.filter((d) => d.status === 'unimplemented').length} of them have no Jira work linked at all, so they cannot progress until someone creates and owns the work.`,
      ],
      list: stalled.map((d) => ({
        label: `${d.key} ${d.title}`,
        meta: `${personName(d.ownerId)} · ${d.daysSinceUpdate} days · ${d.status.replace('_', ' ')}`,
        value: usd(d.deferred!.result),
        href: `/dashboards/decisions/${d.id}`,
      })),
      sources: stalled.slice(0, 3).map((d) => ({ kind: 'confluence' as const, label: d.confluencePage.title, href: `/dashboards/decisions/${d.id}` })),
      simulatorHref: `/simulator?target=${stalled[0].id}&days=${stalled[0].daysSinceUpdate}`,
      focus: { targetId: stalled[0].id, days: stalled[0].daysSinceUpdate },
    }
  }

  if (GOALS.test(p)) return goalsAnswer(prompt)

  if (BLOCKED.test(p)) return blockedAnswer(prompt)

  if (p.includes('capacity') || p.includes('team')) {
    const teams = [...[getTeam('platform'), getTeam('growth'), getTeam('finance'), getTeam('operations')]].sort((a, b) => b.capacityPct - a.capacityPct)
    const threshold = s.rules.capacityWarningPct
    const over = teams.filter((t) => t.capacityPct > threshold)
    return {
      id: `${Date.now()}`,
      prompt,
      paragraphs: [
        over.length
          ? `${over.map((t) => `${t.name} is at ${t.capacityPct}%`).join(', ')} of planned capacity, above the ${threshold}% warning threshold.`
          : `No team is above the ${threshold}% capacity threshold.`,
      ],
      list: teams.map((t) => ({
        label: `${t.name} team`,
        meta: `${t.headcount} people · lead ${personName(t.leadId)}`,
        value: `${t.capacityPct}%`,
        href: `/boards?team=${t.id}`,
      })),
      sources: [{ kind: 'jira', label: 'Team boards', href: '/boards?team=all' }],
    }
  }

  if (OVERVIEW.test(p)) return overviewAnswer(prompt)

  const target = findTarget(prompt)[0]
  if (target) return simAnswer(prompt, target.id, parseDays(p, 14), [])

  if (MONEY.test(p)) return overviewAnswer(prompt)

  // Ask, the way a colleague would, rather than answering a different question.
  const short = prompt.trim().length > 60 ? `${prompt.trim().slice(0, 57)}…` : prompt.trim()
  return chat(
    prompt,
    [
      `I’m not sure what you mean by “${short}”. Which ticket, decision, project or person are you asking about? For example ${examples()}.`,
      'Or ask something broader, like how we’re doing this week or what is blocked.',
    ],
    ctx,
  )
}

/** Words too common to identify anything on their own: "tell me about…" mustn't match "Tell customers about the sale". */
const STOPWORDS = new Set(
  'about above after again also back been before being does doing done down each from give have here into just know like look make many more most much need only over said same show some something such tell than that their them then there these they this those very want were what when where which while will with would could should your yours days weeks week month months slip slips slipping late cost costs help please thanks'.split(' '),
)

export type TargetMatch = { id: string; kind: string; label: string; ref?: string; sub: string; score: number }

/**
 * Resolves free text to simulation targets, best first. Exact Jira/decision keys win,
 * then the longest label or ref that appears in the text, then word overlap.
 * Shared by Ask and the Rovo `find-target` action.
 */
export function findTarget(text: string, limit = 5): TargetMatch[] {
  const q = text.toLowerCase()
  const keys = new Set((text.match(/\b[A-Z][A-Z0-9]+-\d+\b/g) ?? []).map((k) => k.toLowerCase()))
  const words = new Set(q.split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOPWORDS.has(w)))
  const scored: TargetMatch[] = []
  for (const t of simulationTargetsNow()) {
    const label = t.label.toLowerCase()
    const ref = t.ref?.toLowerCase()
    let score = 0
    if ((ref && keys.has(ref)) || keys.has(t.id.toLowerCase())) score = 1000
    else if (t.id.toLowerCase() === q.trim()) score = 900
    else if (label.length > 3 && q.includes(label)) score = 500 + label.length
    else if (ref && q.includes(ref)) score = 400 + ref.length
    else {
      const overlap = label.split(/[^a-z0-9]+/).filter((w) => w.length > 3 && words.has(w)).length
      if (overlap) score = overlap * 10 + (t.kind === 'project' ? 2 : t.kind === 'decision' ? 1 : 0)
    }
    if (score > 0) scored.push({ ...t, score })
  }
  return scored.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label)).slice(0, limit)
}

/** Asks the analyst. Pass the previous answer's `focus` so a follow-up keeps its subject. */
export function ask(prompt: string, focus?: AskFocus): Promise<AskAnswer> {
  const remote = getRemote()
  if (remote) return remote.call<AskAnswer>('ask', { prompt, ...(focus ? { focus } : {}) })
  return new Promise((resolve) => setTimeout(() => resolve(answerPrompt(prompt, focus)), 650))
}

export function targetName(targetId: string): string {
  return describeNode(resolveTarget(targetId))?.label ?? targetId
}
