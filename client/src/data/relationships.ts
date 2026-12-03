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
  // Decisions drive execution
  conf('r1', 'd-idp', 'e-auth', 'drives', 'drives execution', true),
  conf('r2', 'd-gateway', 'e-api', 'drives', 'drives execution'),
  conf('r3', 'd-erp', 'e-erp-core', 'drives', 'drives execution'),
  {
    id: 'r4',
    from: 'd-checkout',
    to: 'e-bill',
    kind: 'drives',
    label: 'drives execution',
    source: 'ai-inferred',
    confirmed: false,
    confidence: 0.82,
    evidence: [
      { source: 'Confluence · Q3 Growth Plan — Checkout', snippet: '“EU one-page checkout ships together with the Stripe billing integration.”' },
      { source: 'Jira · GRW-65', snippet: 'EU VAT rules for checkout — description cites “DEC-12 one-page checkout”.' },
    ],
  },
  {
    id: 'r5',
    from: 'd-pricing',
    to: 'e-bill',
    kind: 'drives',
    label: 'drives execution',
    source: 'ai-inferred',
    confirmed: false,
    confidence: 0.64,
    evidence: [
      { source: 'Confluence · Pricing Council — July', snippet: '“Usage tier billed monthly through the new billing provider.”' },
    ],
  },
  conf('r6', 'd-datasync', 'e-data', 'drives', 'drives execution'),
  {
    id: 'r7',
    from: 'd-cloud',
    to: 'i-platform',
    kind: 'drives',
    label: 'shapes scope',
    source: 'ai-inferred',
    confirmed: false,
    confidence: 0.71,
    evidence: [
      { source: 'Jira · PLAT-86', snippet: 'Decommission legacy gateway VMs — “pending cloud vendor decision”.' },
      { source: 'Confluence · Infrastructure Strategy 2026', snippet: '“Platform Migration is the first consumer of the consolidated vendor.”' },
    ],
  },
  conf('r8', 'd-kyc', 'e-onb', 'drives', 'drives execution'),
  conf('r9', 'd-billing', 'e-bill', 'drives', 'drives execution'),
  {
    id: 'r10',
    from: 'd-hiring',
    to: 'e-auth',
    kind: 'drives',
    label: 'adds capacity',
    source: 'ai-inferred',
    confirmed: true,
    confidence: 0.77,
    evidence: [{ source: 'Confluence · Headcount Review — October', snippet: '“Backfills unblock auth and gateway work.”' }],
  },
  // Work dependencies
  jira('r11', 'e-auth', 'e-api', 'blocks', 'critical path', true),
  jira('r12', 'e-api', 'e-bill', 'blocks', 'blocks checkout', true),
  {
    id: 'r13',
    from: 'e-auth',
    to: 'e-onb',
    kind: 'depends',
    label: 'shares auth session',
    source: 'ai-inferred',
    confirmed: false,
    confidence: 0.88,
    evidence: [
      { source: 'Jira · GRW-46', snippet: 'Reuse auth session in onboarding — “uses the new session tokens from PLAT-101”.' },
      { source: 'Confluence · Onboarding Tech Design', snippet: '“Sign-up hands the user straight into an authenticated session (new auth service).”' },
    ],
  },
  jira('r14', 'e-api', 'e-data', 'blocks', 'CDC via gateway'),
  {
    id: 'r15',
    from: 'e-data',
    to: 'e-erp-fin',
    kind: 'depends',
    label: 'feeds ledger',
    source: 'ai-inferred',
    confirmed: false,
    confidence: 0.74,
    evidence: [
      { source: 'Jira · PLAT-123 → ERP-22', snippet: 'Ledger backfill blocks “Ledger opening balances import”.' },
      { source: 'Confluence · ERP Data Flows', snippet: '“Finance ledger consumes order events from the streaming sync.”' },
    ],
  },
  jira('r16', 'e-erp-core', 'e-erp-fin', 'blocks', 'blocks'),
  // Milestones, initiatives, goals
  jira('r17', 'e-api', 'm-gateway', 'delivers', 'milestone', true),
  jira('r18', 'e-bill', 'm-billing', 'delivers', 'milestone', true),
  jira('r19', 'e-onb', 'm-onboarding', 'delivers', 'milestone'),
  jira('r20', 'e-erp-core', 'm-erp', 'delivers', 'milestone'),
  jira('r21', 'e-erp-fin', 'm-erp', 'delivers', 'milestone'),
  jira('r22', 'm-gateway', 'i-platform', 'delivers', 'delivers'),
  jira('r23', 'm-billing', 'i-growth', 'delivers', 'delivers', true),
  jira('r24', 'm-onboarding', 'i-growth', 'delivers', 'delivers'),
  jira('r25', 'm-erp', 'i-erp', 'delivers', 'delivers'),
  conf('r26', 'i-platform', 'g-cost', 'contributes', 'contributes to'),
  conf('r27', 'i-erp', 'g-cost', 'contributes', 'contributes to'),
  conf('r28', 'i-growth', 'g-revenue', 'contributes', 'ties to revenue', true),
  conf('r29', 'm-onboarding', 'g-onboarding', 'contributes', 'success criteria'),
  {
    id: 'r30',
    from: 'i-platform',
    to: 'g-revenue',
    kind: 'contributes',
    label: 'enables revenue',
    source: 'ai-inferred',
    confirmed: true,
    confidence: 0.81,
    evidence: [{ source: 'Atlassian Goals · Grow digital revenue $5M', snippet: 'Goal update: “depends on partner APIs going live on the new gateway”.' }],
  },
  // Team ownership (structural, does not propagate delay)
  jira('r40', 't-platform', 'e-auth', 'owns', 'owns delivery'),
  jira('r41', 't-platform', 'e-api', 'owns', 'owns delivery'),
  jira('r42', 't-platform', 'e-data', 'owns', 'owns delivery'),
  jira('r43', 't-growth', 'e-onb', 'owns', 'owns delivery'),
  jira('r44', 't-growth', 'e-bill', 'owns', 'owns delivery'),
  jira('r45', 't-operations', 'e-erp-core', 'owns', 'owns delivery'),
  jira('r46', 't-finance', 'e-erp-fin', 'owns', 'owns delivery'),
]
