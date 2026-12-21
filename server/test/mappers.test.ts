import { describe, expect, it } from 'vitest'
import { decisionKey, extractDecisionText, extractIssueKeys, mapDecision, stripTags } from '../src/product/mapDecision'
import { epicIdFor, mapHistory, mapIssue, referencedAccounts, type MapIssueContext } from '../src/product/mapIssue'
import { esc, renderReportStorage } from '../src/product/reportStorage'
import type { JiraIssueJson } from '../src/product/jira'
import { loadEngine } from '../src/engine'
import { SEED_ORG } from '../src/shared/data/org'
import { seedState } from '../src/shared/services/store.core'
import { describeNode, interventionsNow, simulateNow } from '../src/shared/services/index'
import { explainSimulation } from '../src/shared/services/explain'

const ctx = (over: Partial<MapIssueContext> = {}): MapIssueContext => ({
  today: '2026-11-17',
  projectTeam: { GRW: 'growth' },
  blockedStatusNames: ['Blocked'],
  fields: { startDate: '', flagged: '' },
  epicIdByKey: new Map([['GRW-60', 'e-bill']]),
  meta: {},
  ...over,
})

const jiraIssue = (fields: Record<string, unknown>, key = 'GRW-62'): JiraIssueJson => ({
  id: '1',
  key,
  fields: {
    summary: 'Checkout via partner API gateway',
    issuetype: { name: 'story' },
    status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
    project: { key: 'GRW' },
    created: '2026-10-20T08:00:00.000+0000',
    issuelinks: [],
    ...fields,
  },
})

describe('mapIssue', () => {
  it('maps status categories, type, team and a known epic', () => {
    const i = mapIssue(jiraIssue({ parent: { key: 'GRW-60' }, assignee: { accountId: 'acc-1' }, duedate: '2026-12-01' }), [], ctx())
    expect(i).toMatchObject({
      key: 'GRW-62',
      type: 'Story',
      status: 'in_progress',
      teamId: 'growth',
      epicId: 'e-bill',
      assigneeId: 'acc-1',
      startDate: '2026-10-20',
      dueDate: '2026-12-01',
      daysInStatus: 28,
    })
  })

  it('falls back to Task, platform, a synthetic epic, and the start date as due date', () => {
    const i = mapIssue(jiraIssue({ issuetype: { name: 'Epic' }, project: { key: 'NEW' } }, 'NEW-1'), [], ctx())
    expect(i).toMatchObject({ type: 'Task', teamId: 'platform', epicId: 'epic:NEW', dueDate: '2026-10-20', assigneeId: null })
    expect(epicIdFor('NEW-9', 'NEW', ctx())).toBe('epic:NEW-9')
  })

  it('derives "blocked", which Jira has no category for', () => {
    expect(mapIssue(jiraIssue({ status: { name: 'Blocked', statusCategory: { key: 'indeterminate' } } }), [], ctx()).status).toBe('blocked')
    const flagged = ctx({ fields: { startDate: '', flagged: 'customfield_10021' } })
    expect(mapIssue(jiraIssue({ customfield_10021: [{ value: 'Impediment' }] }), [], flagged).status).toBe('blocked')
    const blockedBy = (cat: string) =>
      jiraIssue({ issuelinks: [{ type: { name: 'Blocks' }, inwardIssue: { key: 'PLAT-81', fields: { status: { statusCategory: { key: cat } } } } }] })
    expect(mapIssue(blockedBy('indeterminate'), [], ctx()).status).toBe('blocked')
    expect(mapIssue(blockedBy('done'), [], ctx()).status).toBe('in_progress')
    // Done is done, whatever its links say.
    expect(mapIssue({ ...blockedBy('new'), fields: { ...blockedBy('new').fields, status: { statusCategory: { key: 'done' } } } }, [], ctx()).status).toBe('done')
  })

  it('reads "blocks" in the fixture direction: outward link = this issue blocks that one', () => {
    const i = mapIssue(
      jiraIssue({
        issuelinks: [
          { type: { name: 'Blocks' }, outwardIssue: { key: 'GRW-70' } },
          { type: { name: 'Blocks' }, inwardIssue: { key: 'PLAT-81', fields: { status: { statusCategory: { key: 'done' } } } } },
          { type: { name: 'Relates' }, outwardIssue: { key: 'GRW-71' } },
        ],
      }),
      [],
      ctx(),
    )
    expect(i.blocks).toEqual(['GRW-70'])
  })

  it('turns the changelog into history and measures time in status from the last transition', () => {
    const histories = [
      { created: '2026-11-10T09:00:00.000+0000', author: { accountId: 'acc-2' }, items: [{ field: 'status', fieldId: 'status', fromString: 'To Do', toString: 'In Progress' }] },
      { created: '2026-11-01T09:00:00.000+0000', author: { accountId: 'acc-3' }, items: [{ field: 'assignee', fieldId: 'assignee', from: null, fromString: null, to: 'acc-1', toString: 'Ana' }] },
      { created: '2026-11-12T09:00:00.000+0000', items: [{ field: 'labels', fromString: '', toString: 'x' }] },
    ]
    const i = mapIssue(jiraIssue({ creator: { accountId: 'acc-9' } }), histories, ctx())
    expect(i.daysInStatus).toBe(7)
    expect(i.history).toEqual([
      { date: '2026-10-20', kind: 'created', to: 'Created', by: 'acc-9' },
      { date: '2026-11-01', kind: 'assignee', to: 'Ana', by: 'acc-3' },
      { date: '2026-11-10', kind: 'status', from: 'To Do', to: 'In Progress', by: 'acc-2' },
    ])
    expect(referencedAccounts([i]).sort()).toEqual(['acc-2', 'acc-3', 'acc-9'])
  })

  it('joins app-owned metadata by issue key', () => {
    const i = mapIssue(jiraIssue({}), [], ctx({ meta: { 'GRW-62': { decisionId: 'd-idp', aiFlagged: true, aiFlagReason: 'No owner' } } }))
    expect(i).toMatchObject({ decisionId: 'd-idp', aiFlagged: true, aiFlagReason: 'No owner' })
  })

  it('keeps the created event even with no history', () => {
    expect(mapHistory('2026-01-01T00:00:00Z', undefined, [])).toEqual([{ date: '2026-01-01', kind: 'created', to: 'Created', by: 'system' }])
  })
})

describe('mapDecision', () => {
  const page = {
    id: '123',
    title: 'ADR 14: Identity Provider Consolidation',
    space: { key: 'ENG' },
    history: { createdDate: '2026-09-01T10:00:00Z', createdBy: { accountId: 'acc-owner' } },
    version: { when: '2026-10-20T10:00:00Z', number: 4 },
    body: {
      storage: {
        value:
          '<p>Context first.</p><h2>The decision</h2><p>We consolidate on <strong>Okta</strong> &amp; retire the legacy IdP.</p>' +
          '<ac:structured-macro ac:name="jira"><ac:parameter ac:name="key">PLAT-101</ac:parameter></ac:structured-macro><p>See PLAT-104 and ZZZ-1.</p>',
      },
    },
    _links: { webui: '/spaces/ENG/pages/123' },
  }
  const dctx = (over = {}) => ({
    today: '2026-11-17',
    wikiBase: 'https://acme.atlassian.net/wiki',
    stallThresholdDays: 14,
    issueStatus: new Map([
      ['PLAT-101', 'in_progress'],
      ['PLAT-104', 'done'],
    ]),
    meta: {},
    ...over,
  })

  it('extracts the decision text, linked issues and staleness from the page', () => {
    const d = mapDecision(page, dctx())
    expect(d).toMatchObject({
      id: 'dec:123',
      key: 'ADR-14',
      text: 'We consolidate on Okta & retire the legacy IdP.',
      linkedIssueKeys: ['PLAT-101', 'PLAT-104'], // ZZZ-1 isn't in the pull
      ownerId: 'acc-owner',
      approvedAt: '2026-09-01',
      daysSinceUpdate: 28,
      status: 'stalled',
      progressPct: 50,
      confluencePage: { title: page.title, space: 'ENG', url: 'https://acme.atlassian.net/wiki/spaces/ENG/pages/123' },
    })
  })

  it('never infers money from prose: value comes only from stored metadata', () => {
    expect(mapDecision(page, dctx()).valuePerDay).toBe(0)
    const d = mapDecision(page, dctx({ meta: { 'dec:123': { valuePerDay: 20000, valueBasis: 'Licence savings', ownerId: 'acc-x' } } }))
    expect(d).toMatchObject({ valuePerDay: 20000, valueBasis: 'Licence savings', ownerId: 'acc-x' })
  })

  it('marks decisions with no linked work as unimplemented, recent ones on track', () => {
    expect(mapDecision({ ...page, body: { storage: { value: '<p>No tickets.</p>' } } }, dctx()).status).toBe('unimplemented')
    expect(mapDecision({ ...page, version: { when: '2026-11-15T00:00:00Z' } }, dctx()).status).toBe('on_track')
  })

  it('helpers', () => {
    expect(stripTags('<p>a&nbsp;&lt;b&gt; &#65;&#x42;</p>')).toBe('a <b> AB')
    expect(extractDecisionText('<p></p><p>First real paragraph.</p>')).toBe('First real paragraph.')
    expect(extractDecisionText(`<p>${'x'.repeat(700)}</p>`)).toHaveLength(598)
    expect(extractIssueKeys('<p>OPS-1, ops-2, OPS-1</p>')).toEqual(['OPS-1'])
    expect(decisionKey('Decision DEC-7 on pricing', '9')).toBe('DEC-7')
    expect(decisionKey('Pricing', '9')).toBe('DEC-9')
  })
})

describe('report storage', () => {
  it('renders the engine’s own figures and formulas, escaped', () => {
    loadEngine({ state: seedState(), org: SEED_ORG, actor: { id: 'you', name: 'You' }, directory: {} })
    const result = simulateNow('e-erp-core', 15)
    const xhtml = renderReportStorage({
      title: 'ERP <slip>',
      summary: 'Ops & <b>finance</b>',
      targetLabel: describeNode('e-erp-core')!.label,
      delayDays: 15,
      authorName: 'Alice',
      createdAt: '2026-11-09',
      result,
      explanation: explainSimulation(result),
      interventions: interventionsNow('e-erp-core', 15),
      labelFor: (id) => describeNode(id)?.label ?? id,
    })
    expect(xhtml).toContain('15 days × $35,000/day = $525,000')
    // User text is escaped, never interpreted as markup.
    expect(xhtml).toContain('Ops &amp; &lt;b&gt;finance&lt;/b&gt;')
    expect(xhtml).not.toContain('<b>finance')
    expect(xhtml).toMatch(/<h2>Interventions<\/h2>\s*<table/)
    // The pinned intervention figure: escalating recovers 10 days and avoids $350,000.
    expect(xhtml).toContain('<td><p>Escalate DEC-11 to Tom Okafor</p></td><td><p>10</p></td><td><p>$0</p></td><td><p>$350,000</p></td>')
    expect(xhtml).toContain('frozen at the moment of publishing')
    expect(esc('"<&>"')).toBe('&quot;&lt;&amp;&gt;&quot;')
  })
})
