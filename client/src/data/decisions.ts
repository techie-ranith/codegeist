import type { Decision } from './types'

const page = (title: string, space = 'IMPACT') => ({
  title,
  space,
  url: `https://thecompany.atlassian.net/wiki/spaces/${space}/pages/${encodeURIComponent(title)}`,
})

/**
 * Three approved decisions for the New Year Sale. Only DEC-01 is stalled: Leo approved
 * the 20% discount on 1 Dec but never sent the final list of sale products.
 * Value per day is the business's own input: $3,000 lost profit + $200 storage per late day.
 */
export const DECISIONS: Decision[] = [
  {
    id: 'd-discount',
    key: 'DEC-01',
    title: 'Give 20% off in the New Year Sale',
    text: 'Products on the final sale list get 20% off from 1 to 30 January 2027. Leo sends the final list of sale products so the online store can be updated.',
    confluencePage: page('DEC-01 — Give 20% off in the New Year Sale'),
    ownerId: 'leo',
    approvedAt: '2026-12-01',
    daysSinceUpdate: 21,
    status: 'stalled',
    progressPct: 0,
    linkedIssueKeys: ['SALE-5'],
    valuePerDay: 3200,
    valueBasis: 'Lost profit $3,000 a day (30% of $10,000 extra sales) + $200 a day extra storage',
    epicIds: ['e-store'],
    milestoneId: 'm-sale-start',
    changeLog: [],
    escalation: {
      recommendation:
        'The store prices (SALE-5) can’t be updated until Leo sends the final list of sale products. Ask Leo to send it, with a reply due within 2 days.',
      to: 'grace',
    },
  },
  {
    id: 'd-stock',
    key: 'DEC-02',
    title: 'Stock up on our 50 best-selling products',
    text: 'The warehouse orders extra stock of our 50 best-selling products so they don’t sell out during the sale.',
    confluencePage: page('DEC-02 — Stock up on our 50 best-selling products'),
    ownerId: 'ben',
    approvedAt: '2026-12-04',
    daysSinceUpdate: 4,
    status: 'on_track',
    progressPct: 60,
    linkedIssueKeys: ['SALE-10'],
    valuePerDay: 0,
    valueBasis: 'No daily value entered (the decision is on track)',
    epicIds: ['e-stock'],
    milestoneId: 'm-stock-ready',
    changeLog: [],
  },
  {
    id: 'd-emails',
    key: 'DEC-03',
    title: 'Send no sale emails until checkout is tested',
    text: 'Marketing sends no sale emails until checkout has been tested with the sale prices, so no customer lands on a broken checkout.',
    confluencePage: page('DEC-03 — Send no sale emails until checkout is tested'),
    ownerId: 'leo',
    approvedAt: '2026-12-14',
    daysSinceUpdate: 4,
    status: 'on_track',
    progressPct: 0,
    linkedIssueKeys: ['SALE-9'],
    valuePerDay: 0,
    valueBasis: 'Protects customers from a broken checkout (not counted in $)',
    epicIds: ['e-promo'],
    milestoneId: 'm-sale-start',
    changeLog: [],
  },
]
