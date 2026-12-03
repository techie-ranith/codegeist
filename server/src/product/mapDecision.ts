/**
 * Confluence page → ImpactMesh `Decision`.
 *
 * The hybrid boundary is explicit here: Confluence owns the prose (title, text,
 * page, dates), Forge Storage owns the money. `valuePerDay` and friends come only
 * from `DecisionMeta`, which people edit — the codebase's rule is that financial
 * inputs are "owned and editable by people, never by AI", so nothing here infers
 * a value from page text. Text extraction is a plain regex, not a model.
 */
import type { Decision, DecisionChange } from '../shared/data/types'
import { daysBetween } from '../shared/lib/format'

export type ConfluencePageJson = {
  id: string
  title: string
  space?: { key: string }
  history?: { createdDate?: string; createdBy?: { accountId?: string } }
  version?: { when?: string; number?: number }
  body?: { storage?: { value?: string } }
  _links?: { webui?: string }
}

export type DecisionMeta = {
  ownerId?: string
  valuePerDay?: number
  valueBasis?: string
  epicIds?: string[]
  milestoneId?: string
  changeLog?: DecisionChange[]
  escalation?: { recommendation: string; to: string }
}

export type MapDecisionContext = {
  today: string
  /** e.g. https://site.atlassian.net/wiki */
  wikiBase: string
  stallThresholdDays: number
  /** Status of every issue in the live pull, by key. Links to unknown keys are dropped. */
  issueStatus: Map<string, string>
  meta: Record<string, DecisionMeta>
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export function stripTags(xhtml: string): string {
  return xhtml
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e.startsWith('#x')) return String.fromCodePoint(parseInt(e.slice(2), 16))
      if (e.startsWith('#')) return String.fromCodePoint(Number(e.slice(1)))
      return ENTITIES[e.toLowerCase()] ?? m
    })
    .replace(/\s+/g, ' ')
    .trim()
}

/** The paragraph after a heading that mentions "decision"; otherwise the first non-empty paragraph. */
export function extractDecisionText(xhtml: string): string {
  const afterHeading = xhtml.match(/<h[1-4][^>]*>[^<]*decision[^<]*<\/h[1-4]>\s*<p[^>]*>([\s\S]*?)<\/p>/i)
  const candidate = afterHeading?.[1] ?? [...xhtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => m[1]).find((p) => stripTags(p))
  const text = stripTags(candidate ?? '')
  return text.length > 600 ? `${text.slice(0, 597)}…` : text
}

/** Issue keys from Jira macros plus any bare keys in the text. */
export function extractIssueKeys(xhtml: string): string[] {
  const keys = new Set<string>()
  for (const m of xhtml.matchAll(/<ac:parameter ac:name="key">\s*([A-Z][A-Z0-9_]+-\d+)\s*<\/ac:parameter>/g)) keys.add(m[1])
  for (const m of stripTags(xhtml).matchAll(/\b([A-Z][A-Z0-9_]+-\d+)\b/g)) keys.add(m[1])
  return [...keys]
}

export function decisionKey(title: string, pageId: string): string {
  const m = title.match(/\b(DEC|ADR)[-\s]?(\d+)\b/i)
  return m ? `${m[1].toUpperCase()}-${m[2]}` : `DEC-${pageId}`
}

export function mapDecision(page: ConfluencePageJson, ctx: MapDecisionContext): Decision {
  const id = `dec:${page.id}`
  const meta = ctx.meta[id] ?? {}
  const body = page.body?.storage?.value ?? ''
  const linkedIssueKeys = extractIssueKeys(body).filter((k) => ctx.issueStatus.has(k))
  const created = (page.history?.createdDate ?? `${ctx.today}T00:00:00Z`).slice(0, 10)
  const updated = (page.version?.when ?? created).slice(0, 10)
  const daysSinceUpdate = Math.max(0, daysBetween(updated, ctx.today))
  const done = linkedIssueKeys.filter((k) => ctx.issueStatus.get(k) === 'done').length
  const changeLog = meta.changeLog ?? []

  const status: Decision['status'] = !linkedIssueKeys.length
    ? 'unimplemented'
    : daysSinceUpdate >= ctx.stallThresholdDays
      ? 'stalled'
      : changeLog.length
        ? 'changed'
        : 'on_track'

  return {
    id,
    key: decisionKey(page.title, page.id),
    title: page.title,
    text: extractDecisionText(body),
    confluencePage: {
      title: page.title,
      space: page.space?.key ?? '',
      url: `${ctx.wikiBase.replace(/\/$/, '')}${page._links?.webui ?? `/pages/${page.id}`}`,
    },
    ownerId: meta.ownerId ?? page.history?.createdBy?.accountId ?? 'system',
    approvedAt: created,
    daysSinceUpdate,
    status,
    progressPct: linkedIssueKeys.length ? Math.round((done / linkedIssueKeys.length) * 100) : 0,
    linkedIssueKeys,
    valuePerDay: meta.valuePerDay ?? 0,
    valueBasis: meta.valueBasis ?? 'Not set — a value per day is entered by a person in ImpactMesh, never inferred.',
    epicIds: meta.epicIds ?? [],
    ...(meta.milestoneId ? { milestoneId: meta.milestoneId } : {}),
    changeLog,
    ...(meta.escalation ? { escalation: meta.escalation } : {}),
  }
}
