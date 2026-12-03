/**
 * Jira REST calls. Everything user-facing runs `asUser()`, so people only ever see
 * issues they're allowed to see and Jira's history records the real person.
 */
import api, { route } from '@forge/api'
import { expectOk, type ProductResponse } from './http'

export type JiraIssueJson = {
  id: string
  key: string
  fields: Record<string, any>
  changelog?: { histories?: JiraHistory[] }
}
export type JiraHistory = {
  created: string
  author?: { accountId?: string; displayName?: string }
  items: { field: string; fieldId?: string; fromString?: string | null; toString?: string | null; from?: string | null; to?: string | null }[]
}
export type JiraUser = { accountId: string; displayName: string }
export type JiraLinkType = { id: string; name: string; inward: string; outward: string }
export type JiraIssueType = { id: string; name: string; subtask?: boolean }

export interface JiraClient {
  /** The site's base URL, e.g. https://acme.atlassian.net. */
  baseUrl(): Promise<string>
  myself(): Promise<JiraUser>
  hasGlobalPermission(permission: string): Promise<boolean>
  userGroups(accountId: string): Promise<string[]>
  usersBulk(accountIds: string[]): Promise<JiraUser[]>
  projectExists(key: string): Promise<boolean>
  issueTypes(projectKey: string): Promise<JiraIssueType[]>
  linkTypes(): Promise<JiraLinkType[]>
  createIssue(fields: Record<string, unknown>): Promise<{ id: string; key: string }>
  createLink(typeName: string, inwardKey: string, outwardKey: string): Promise<void>
  search(jql: string, fields: string[], max: number): Promise<JiraIssueJson[]>
  changelogs(keys: string[]): Promise<Record<string, JiraHistory[]>>
}

/** Only what these calls send; headers are always the JSON pair below. */
type RequestOptions = { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: string }
type Requester = (path: ReturnType<typeof route>, init?: RequestOptions) => Promise<ProductResponse>

const JSON_HEADERS = { Accept: 'application/json', 'Content-Type': 'application/json' }

export function forgeJira(as: 'user' | 'app' = 'user'): JiraClient {
  const fetcher = as === 'user' ? api.asUser() : api.asApp()
  const req: Requester = (path, init) => fetcher.requestJira(path, { headers: JSON_HEADERS, ...init }) as Promise<ProductResponse>
  return jiraClient(req)
}

export function jiraClient(req: Requester): JiraClient {
  return {
    async baseUrl() {
      const info = await expectOk(await req(route`/rest/api/3/serverInfo`), 'read site information')
      return String(info?.baseUrl ?? '')
    },

    async myself() {
      const me = await expectOk(await req(route`/rest/api/3/myself`), 'read your Atlassian profile')
      return { accountId: me.accountId, displayName: me.displayName }
    },

    async hasGlobalPermission(permission) {
      const q = new URLSearchParams({ permissions: permission })
      const res = await expectOk(await req(route`/rest/api/3/mypermissions?${q}`), 'check your Jira permissions')
      return Boolean(res?.permissions?.[permission]?.havePermission)
    },

    async userGroups(accountId) {
      const q = new URLSearchParams({ accountId })
      const groups = await expectOk<{ name: string }[]>(await req(route`/rest/api/3/user/groups?${q}`), 'read group membership')
      return groups.map((g) => g.name)
    },

    async usersBulk(accountIds) {
      const out: JiraUser[] = []
      for (let i = 0; i < accountIds.length; i += 50) {
        const q = new URLSearchParams({ maxResults: '50' })
        for (const id of accountIds.slice(i, i + 50)) q.append('accountId', id)
        const page = await expectOk(await req(route`/rest/api/3/user/bulk?${q}`), 'look up users')
        for (const u of page?.values ?? []) out.push({ accountId: u.accountId, displayName: u.displayName })
      }
      return out
    },

    async projectExists(key) {
      const res = await req(route`/rest/api/3/project/${key}`)
      if (res.status === 404) return false
      await expectOk(res, `read Jira project ${key}`)
      return true
    },

    async issueTypes(projectKey) {
      const q = new URLSearchParams({ maxResults: '100' })
      const res = await expectOk(
        await req(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes?${q}`),
        `read issue types for ${projectKey}`,
      )
      return (res?.issueTypes ?? res?.values ?? []).map((t: any) => ({ id: t.id, name: t.name, subtask: t.subtask }))
    },

    async linkTypes() {
      const res = await expectOk(await req(route`/rest/api/3/issueLinkType`), 'read issue link types')
      return res?.issueLinkTypes ?? []
    },

    async createIssue(fields) {
      const res = await expectOk(
        await req(route`/rest/api/3/issue`, { method: 'POST', body: JSON.stringify({ fields }) }),
        'create the Jira issue',
      )
      return { id: res.id, key: res.key }
    },

    async createLink(typeName, inwardKey, outwardKey) {
      await expectOk(
        await req(route`/rest/api/3/issueLink`, {
          method: 'POST',
          body: JSON.stringify({ type: { name: typeName }, inwardIssue: { key: inwardKey }, outwardIssue: { key: outwardKey } }),
        }),
        `link ${inwardKey} to ${outwardKey}`,
      )
    },

    async search(jql, fields, max) {
      const issues: JiraIssueJson[] = []
      let nextPageToken: string | undefined
      do {
        const page = await expectOk(
          await req(route`/rest/api/3/search/jql`, {
            method: 'POST',
            body: JSON.stringify({ jql, fields, maxResults: Math.min(100, max - issues.length), ...(nextPageToken ? { nextPageToken } : {}) }),
          }),
          'search Jira',
        )
        issues.push(...(page?.issues ?? []))
        nextPageToken = page?.isLast === false ? page.nextPageToken : undefined
      } while (nextPageToken && issues.length < max)
      return issues.slice(0, max)
    },

    async changelogs(keys) {
      const out: Record<string, JiraHistory[]> = {}
      if (!keys.length) return out
      // One bulk call per 100 issues, rather than 100 sequential calls that would
      // eat most of the 25s function budget.
      for (let i = 0; i < keys.length; i += 100) {
        const part = keys.slice(i, i + 100)
        const res = await req(route`/rest/api/3/issue/bulkfetch`, {
          method: 'POST',
          body: JSON.stringify({ issueIdsOrKeys: part, fields: ['status'], expand: ['changelog'] }),
        })
        const body = await expectOk(res, 'read issue history')
        for (const issue of body?.issues ?? []) out[issue.key] = issue.changelog?.histories ?? []
      }
      // Fallback for issues bulkfetch returned without a changelog: page them individually, 10 at a time.
      const missing = keys.filter((k) => !(k in out))
      for (let i = 0; i < missing.length; i += 10) {
        await Promise.all(
          missing.slice(i, i + 10).map(async (key) => {
            const q = new URLSearchParams({ maxResults: '100' })
            const page = await expectOk(await req(route`/rest/api/3/issue/${key}/changelog?${q}`), `read history of ${key}`)
            out[key] = page?.values ?? []
          }),
        )
      }
      return out
    },
  }
}
