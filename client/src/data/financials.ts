import type { FinancialProfile } from './types'

/**
 * Explicit business inputs. Every $ figure in the app is computed from these with the
 * formulas in src/lib/impact.ts. Values are illustrative demo assumptions.
 *
 * Both lines hang off the "Sale starts" milestone, so any delay that reaches it
 * (for example SALE-5 → SALE-1 → Sale starts) is costed by both.
 */
export const FINANCIAL_PROFILES: FinancialProfile[] = [
  {
    id: 'fp-sale-sales',
    entityId: 'm-sale-start',
    initiativeId: 'i-sale',
    name: 'Extra sales from the New Year Sale',
    note: 'Yearly rate of $10,000 a day. The sale itself lasts 30 days.',
    model: 'revenue',
    expectedAnnualRevenue: 3650000,
    dailyCost: 0,
    marginPct: 30,
    targetSavings: 0,
    upliftPct: 0,
    benefitStartDate: '2027-01-01',
    ownerId: 'nina',
    updatedAt: '2026-12-01',
    audit: [{ date: '2026-12-01', by: 'nina', field: 'Margin %', before: '35%', after: '30%' }],
  },
  {
    id: 'fp-sale-storage',
    entityId: 'm-sale-start',
    initiativeId: 'i-sale',
    name: 'Extra storage for sale stock',
    note: 'Charged for each day the sale is late.',
    model: 'cost',
    expectedAnnualRevenue: 0,
    dailyCost: 200,
    marginPct: 0,
    targetSavings: 0,
    upliftPct: 0,
    benefitStartDate: '2027-01-01',
    ownerId: 'ben',
    updatedAt: '2026-12-07',
    audit: [{ date: '2026-12-07', by: 'ben', field: 'Daily cost', before: '$150', after: '$200' }],
  },
]
