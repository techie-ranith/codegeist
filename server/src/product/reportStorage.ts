/**
 * Renders an impact report as Confluence storage-format XHTML.
 *
 * The sections mirror what the in-app "Approve Confluence publish" modal promises
 * (summary, exposure & formulas, affected items, interventions, assumptions), and
 * every figure is copied from the engine's result — including each Calculation's
 * `expression`, which already spells out the formula with its inputs — so the page
 * and the screen show the same numbers.
 */
import type { EvaluatedIntervention, SimulationResult } from '../shared/lib/impact'
import { usd } from '../shared/lib/format'
import type { BriefView } from '../shared/services/index'

export type ReportPageInput = {
  title: string
  summary: string
  targetLabel: string
  delayDays: number
  authorName: string
  createdAt: string
  result: SimulationResult
  explanation: { headline: string; paragraphs: string[]; citations: { from: string; to: string; label: string; source: string; inferred: boolean }[] }
  interventions: EvaluatedIntervention[]
  labelFor: (id: string) => string
  appUrl?: string
  /** Set for an executive brief: rendered first, with the simulation below as evidence. */
  brief?: BriefView
}

export function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const p = (s: string) => `<p>${esc(s)}</p>`
const h = (level: 2 | 3, s: string) => `<h${level}>${esc(s)}</h${level}>`

function table(headers: string[], rows: (string | number)[][]): string {
  const th = headers.map((x) => `<th><p><strong>${esc(x)}</strong></p></th>`).join('')
  const tr = rows.map((r) => `<tr>${r.map((c) => `<td><p>${esc(c)}</p></td>`).join('')}</tr>`).join('')
  return `<table data-layout="default"><tbody><tr>${th}</tr>${tr}</tbody></table>`
}

function panel(kind: 'info' | 'note' | 'warning', body: string): string {
  return `<ac:structured-macro ac:name="${kind}"><ac:rich-text-body>${body}</ac:rich-text-body></ac:structured-macro>`
}

const GOAL_LIGHT = { healthy: 'Green', watch: 'Amber', attention: 'Red', info: 'Grey' } as const

/** The executive part of a brief: headline, the one recommendation, goals. */
export function renderBriefStorage(b: BriefView): string {
  const out: string[] = [panel('note', p(b.headline))]
  const r = b.recommendation
  if (r) {
    out.push(
      h(2, `Recommendation: ${r.title}`),
      p(r.description),
      table(
        ['Time recovered', 'Loss avoided', 'Cost', 'Risk'],
        [[`${r.daysRecovered} of ${r.slipDays} days`, usd(r.avoided.result), usd(r.cost.result), `${r.risk} — ${r.riskNote}`]],
      ),
      p(`How the loss avoided is calculated: ${r.avoided.expression}`),
    )
  }
  out.push(
    h(2, 'Strategic goals'),
    table(
      ['Goal', 'Status', 'Progress', 'Owner', `Exposure if work slips ${b.goals[0]?.exposure.days ?? 30} days`],
      b.goals.map((g) => [g.title, `${GOAL_LIGHT[g.health]} — ${g.status}`, `${g.progressPct}%`, g.ownerName, usd(g.exposure.total)]),
    ),
    h(2, 'Value at risk'),
    table(
      ['Component', 'Formula', 'Amount'],
      [
        ...b.valueAtRisk.calculations.map((c) => [c.label, c.expression, usd(c.result)]),
        ['Total', b.valueAtRisk.note ?? '', usd(b.valueAtRisk.total)],
      ],
    ),
    h(2, 'Evidence: the biggest single cause'),
  )
  return out.join('')
}

export function renderReportStorage(r: ReportPageInput): string {
  const res = r.result
  const out: string[] = []
  if (r.brief) out.push(renderBriefStorage(r.brief))

  out.push(
    panel(
      'info',
      p(r.explanation.headline) +
        p(`Scenario: ${r.targetLabel} slips ${r.delayDays} days. Prepared by ${r.authorName} on ${r.createdAt} with ImpactMesh.`),
    ),
  )

  out.push(h(2, 'Summary'), p(r.summary))
  for (const para of r.explanation.paragraphs) out.push(p(para))

  out.push(h(2, 'Exposure and formulas'))
  const calcs = res.calculations.filter((c) => c.category !== 'gross-profit')
  if (calcs.length) {
    out.push(table(['Exposure', 'Formula', 'Amount'], calcs.map((c) => [c.label, c.expression, usd(c.result)])))
  } else {
    out.push(p('No financial profile sits downstream of this slip, so there is no $ exposure.'))
  }
  out.push(
    table(
      ['Total', 'Amount'],
      [
        ['Cost exposure', usd(res.totals.cost)],
        ['Revenue timing', usd(res.totals.revenue)],
        ['Gross profit timing', usd(res.totals.grossProfit)],
        ['Delayed benefit', usd(res.totals.benefit)],
        ['Total exposure', usd(res.totals.total)],
      ],
    ),
  )

  out.push(h(2, 'Affected items'))
  const affected = res.affected.filter((a) => a.depth > 0)
  if (affected.length) {
    out.push(
      table(
        ['Item', 'Levels downstream', 'Delay received'],
        affected.map((a) => [r.labelFor(a.id), a.depth, `${a.delayDays} days`]),
      ),
    )
  } else {
    out.push(p('Nothing downstream is delayed.'))
  }
  if (res.absorbed.length) {
    out.push(h(3, 'Absorbed by slack'))
    out.push(
      table(
        ['Item', 'Slack', 'Delay that reached it'],
        res.absorbed.map((a) => [r.labelFor(a.id), `${a.slackDays} days`, `${a.incomingDays} days`]),
      ),
    )
  }

  out.push(h(2, 'Interventions'))
  if (r.interventions.length) {
    out.push(
      table(
        ['Option', 'Days recovered', 'Cost', 'Exposure avoided', 'Risk', 'Recommended'],
        r.interventions.map((i) => [
          i.title,
          i.daysRecovered,
          usd(i.cost.result),
          usd(i.avoided.result),
          `${i.risk} — ${i.riskNote}`,
          i.recommended ? 'Yes' : '',
        ]),
      ),
    )
  } else {
    out.push(p('No interventions apply to this scenario.'))
  }

  out.push(h(2, 'Assumptions'))
  const inferred = r.explanation.citations.filter((c) => c.inferred)
  out.push(
    `<ul>${[
      'Figures are computed by the ImpactMesh deterministic engine from the financial inputs owned by people in ImpactMesh. AI only explains them; it never produces numbers.',
      `Confidence: ${res.confidence.confirmedPct}% of the dependency path is confirmed (${res.confidence.confirmed} confirmed, ${res.confidence.inferred} AI-inferred links).`,
      ...(inferred.length
        ? [`AI-inferred links on the path: ${inferred.map((c) => `${c.from} → ${c.to}`).join('; ')}. Confirming or rejecting them changes the result.`]
        : []),
      'These numbers are frozen at the moment of publishing. Later changes to inputs do not alter this page.',
    ]
      .map((x) => `<li><p>${esc(x)}</p></li>`)
      .join('')}</ul>`,
  )

  if (r.appUrl) out.push(p(`Re-run this scenario in ImpactMesh: ${r.appUrl}`))
  return out.join('\n')
}
