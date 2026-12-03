import type { Deps } from '../src/handlers'
import type { ConfluenceClient } from '../src/product/confluence'
import type { JiraClient, JiraIssueJson, JiraHistory } from '../src/product/jira'
import type { ConfluencePageJson } from '../src/product/mapDecision'
import { memoryKv } from '../src/storage/kv'

export const SITE = 'https://acme.atlassian.net'
export const ALICE = '557058:aaaaaaaa-1111-2222-3333-444444444444'
export const BOB = '557058:bbbbbbbb-1111-2222-3333-444444444444'

export type FakeJira = JiraClient & {
  created: { fields: Record<string, any>; key: string }[]
  links: { type: string; inward: string; outward: string }[]
  admins: Set<string>
  projects: Set<string>
  issues: JiraIssueJson[]
  histories: Record<string, JiraHistory[]>
  groups: Record<string, string[]>
  me: string
}

export function fakeJira(opts: Partial<Pick<FakeJira, 'me' | 'issues' | 'histories'>> & { projects?: string[] } = {}): FakeJira {
  const names: Record<string, string> = { [ALICE]: 'Alice Ng', [BOB]: 'Bob Ortiz' }
  let seq = 900
  const j: FakeJira = {
    me: opts.me ?? ALICE,
    created: [],
    links: [],
    admins: new Set(),
    projects: new Set(opts.projects ?? ['OPS']),
    issues: opts.issues ?? [],
    histories: opts.histories ?? {},
    groups: {},
    async baseUrl() {
      return SITE
    },
    async myself() {
      return { accountId: j.me, displayName: names[j.me] ?? 'Someone' }
    },
    async hasGlobalPermission(p) {
      return p === 'ADMINISTER' && j.admins.has(j.me)
    },
    async userGroups(id) {
      return j.groups[id] ?? []
    },
    async usersBulk(ids) {
      return ids.filter((id) => names[id]).map((id) => ({ accountId: id, displayName: names[id] }))
    },
    async projectExists(key) {
      return j.projects.has(key)
    },
    async issueTypes() {
      return [
        { id: '10001', name: 'Task' },
        { id: '10002', name: 'Story' },
        { id: '10003', name: 'Sub-task', subtask: true },
      ]
    },
    async linkTypes() {
      return [
        { id: '1', name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
        { id: '2', name: 'Relates', inward: 'relates to', outward: 'relates to' },
      ]
    },
    async createIssue(fields) {
      const key = `${(fields.project as { key: string }).key}-${++seq}`
      j.created.push({ fields: fields as Record<string, any>, key })
      return { id: String(seq), key }
    },
    async createLink(type, inward, outward) {
      // Only issues created in this fake "exist"; demo keys like PLAT-101 don't.
      if (!j.created.some((c) => c.key === outward)) throw new Error(`Issue ${outward} not found`)
      j.links.push({ type, inward, outward })
    },
    async search(_jql, _fields, max) {
      return j.issues.slice(0, max)
    },
    async changelogs(keys) {
      return Object.fromEntries(keys.map((k) => [k, j.histories[k] ?? []]))
    },
  }
  return j
}

export type FakeConfluence = ConfluenceClient & { pages: { spaceId: string; title: string; storage: string; parentId?: string }[]; labels: Record<string, string[]>; decisions: ConfluencePageJson[] }

export function fakeConfluence(spaces: Record<string, string> = { PMO: '98765' }): FakeConfluence {
  const c: FakeConfluence = {
    pages: [],
    labels: {},
    decisions: [],
    async spaceId(key) {
      return spaces[key] ?? null
    },
    async createPage({ spaceId, parentId, title, storage }) {
      const id = String(5000 + c.pages.length)
      c.pages.push({ spaceId, title, storage, ...(parentId ? { parentId } : {}) })
      return { id, url: `${SITE}/wiki/spaces/PMO/pages/${id}` }
    },
    async addLabels(pageId, labels) {
      c.labels[pageId] = labels
    },
    async decisionPages() {
      return { pages: c.decisions, wikiBase: `${SITE}/wiki` }
    },
  }
  return c
}

export function setup(opts: { jira?: FakeJira; confluence?: FakeConfluence; kv?: ReturnType<typeof memoryKv>; now?: Date } = {}) {
  const kv = opts.kv ?? memoryKv()
  const jira = opts.jira ?? fakeJira()
  const confluence = opts.confluence ?? fakeConfluence()
  const logs: string[] = []
  const deps: Deps = {
    kv,
    jira: () => jira,
    confluence: () => confluence,
    now: () => opts.now ?? new Date('2026-11-17T09:00:00Z'),
    log: (msg) => logs.push(msg),
  }
  return { kv, jira, confluence, deps, logs, ctx: (accountId = jira.me) => ({ accountId, siteUrl: SITE, cloudId: 'cloud-1' }) }
}
