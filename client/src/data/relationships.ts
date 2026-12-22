import type { Relationship } from './types'

const jira = (
  id: string,
  from: string,
  to: string,
  kind: Relationship['kind'],
  label: string,
  critical = false,
): Relationship => ({ id, from, to, kind, label, source: 'jira', confirmed: true, critical })

const conf = (
  id: string,
  from: string,
  to: string,
  kind: Relationship['kind'],
  label: string,
  critical = false,
): Relationship => ({ id, from, to, kind, label, source: 'confluence', confirmed: true, critical })

/**
 * Edge direction = direction of impact: if `from` slips, `to` is affected.
 * `owns` edges are structural only and never propagate a delay.
 */
export const RELATIONSHIPS: Relationship[] = [
  // Decisions drive the work
  conf('r1', 'd-discount', 'e-store', 'drives', 'needs the sale product list', true),
  conf('r2', 'd-stock', 'e-stock', 'drives', 'drives the stock work'),
  conf('r3', 'd-emails', 'e-promo', 'drives', 'holds emails until checkout works'),
  // Work dependencies (from Jira "blocks" links between the epics' tasks)
  jira('r4', 'e-store', 'e-promo', 'blocks', 'checkout test before the sale email'),
  jira('r5', 'e-stock', 'e-store', 'blocks', 'stock and support before the sale starts'),
  // Milestones, initiative, goals
  jira('r6', 'e-store', 'm-sale-start', 'delivers', 'milestone', true),
  jira('r7', 'e-promo', 'm-sale-start', 'delivers', 'milestone'),
  jira('r8', 'e-stock', 'm-stock-ready', 'delivers', 'milestone'),
  jira('r9', 'm-stock-ready', 'm-sale-start', 'delivers', 'stock needed for the sale'),
  jira('r10', 'm-sale-start', 'i-sale', 'delivers', 'delivers', true),
  conf('r11', 'm-sale-start', 'g-sale-start', 'contributes', 'success criteria', true),
  conf('r12', 'g-sale-start', 'g-sale-revenue', 'contributes', 'sales begin when the sale starts', true),
  conf('r13', 'i-sale', 'g-sale-revenue', 'contributes', 'ties to revenue'),
  conf('r14', 'm-stock-ready', 'g-sale-stock', 'contributes', 'success criteria'),
  // Links the AI suggests; a person confirms or rejects them in Admin → Relationship review
  {
    id: 'r15',
    from: 'd-discount',
    to: 'e-promo',
    kind: 'drives',
    label: 'banners show the discount',
    source: 'ai-inferred',
    confirmed: false,
    confidence: 0.86,
    evidence: [
      { source: 'Jira · SALE-8', snippet: 'Design the sale banners and email: “Banners say 20% off everything on the sale list.”' },
      { source: 'Confluence · DEC-01 Give 20% off in the New Year Sale', snippet: '“Products on the final sale list get 20% off from 1 to 30 January.”' },
    ],
  },
  {
    id: 'r16',
    from: 'e-stock',
    to: 'g-sale-revenue',
    kind: 'contributes',
    label: 'stock limits January sales',
    source: 'ai-inferred',
    confirmed: false,
    confidence: 0.74,
    evidence: [{ source: 'Confluence · DEC-02 Stock up on our 50 best-selling products', snippet: '“If best-sellers sell out, the sale earns less.”' }],
  },
  {
    id: 'r17',
    from: 'd-stock',
    to: 'g-sale-stock',
    kind: 'contributes',
    label: 'delivers the stock goal',
    source: 'ai-inferred',
    confirmed: false,
    confidence: 0.69,
    evidence: [{ source: 'Jira · SALE-10', snippet: 'Stock the best-selling products: “Ordered under DEC-02.”' }],
  },
  // Team ownership (structural, does not propagate delay)
  jira('r40', 't-platform', 'e-store', 'owns', 'owns delivery'),
  jira('r41', 't-growth', 'e-promo', 'owns', 'owns delivery'),
  jira('r42', 't-operations', 'e-stock', 'owns', 'owns delivery'),
]
