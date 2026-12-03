/**
 * Confluence REST calls, as the signed-in user.
 */
import api, { route } from '@forge/api'
import { AppError } from '../errors'
import type { ConfluencePageJson } from './mapDecision'
import { expectOk, type ProductResponse } from './http'

export interface ConfluenceClient {
  spaceId(spaceKey: string): Promise<string | null>
  createPage(input: { spaceId: string; parentId?: string; title: string; storage: string }): Promise<{ id: string; url: string }>
  addLabels(pageId: string, labels: string[]): Promise<void>
  /** Pages in the given spaces carrying any of the labels, with storage bodies. */
  decisionPages(spaceKeys: string[], labels: string[], limit: number): Promise<{ pages: ConfluencePageJson[]; wikiBase: string }>
}

/** Only what these calls send; headers are always the JSON pair below. */
type RequestOptions = { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: string }
type Requester = (path: ReturnType<typeof route>, init?: RequestOptions) => Promise<ProductResponse>

const JSON_HEADERS = { Accept: 'application/json', 'Content-Type': 'application/json' }

export function forgeConfluence(): ConfluenceClient {
  const fetcher = api.asUser()
  return confluenceClient((path, init) => fetcher.requestConfluence(path, { headers: JSON_HEADERS, ...init }) as Promise<ProductResponse>)
}

/** CQL string literal: quotes and backslashes escaped. */
const cqlString = (s: string) => `"${s.replace(/["\\]/g, '\\$&')}"`

export function confluenceClient(req: Requester): ConfluenceClient {
  return {
    async spaceId(spaceKey) {
      const q = new URLSearchParams({ keys: spaceKey, limit: '1' })
      const res = await expectOk(await req(route`/wiki/api/v2/spaces?${q}`), `find Confluence space ${spaceKey}`)
      return res?.results?.[0]?.id ?? null
    },

    async createPage({ spaceId, parentId, title, storage }) {
      const send = (t: string) =>
        req(route`/wiki/api/v2/pages`, {
          method: 'POST',
          body: JSON.stringify({
            spaceId,
            status: 'current',
            title: t,
            ...(parentId ? { parentId } : {}),
            body: { representation: 'storage', value: storage },
          }),
        })
      let res = await send(title)
      // Titles are unique per space. Publishing the same report twice is legitimate,
      // so retry once with a disambiguating suffix rather than failing.
      if (res.status === 400) {
        const text = await res.text()
        if (/title/i.test(text) && /(already exists|same title)/i.test(text)) {
          res = await send(`${title} (${new Date().toISOString().slice(0, 16).replace('T', ' ')})`)
        } else {
          throw new AppError('BAD_REQUEST', `Confluence rejected the page: ${text.slice(0, 300)}`, 400)
        }
      }
      const page = await expectOk(res, 'create the Confluence page')
      const base = String(page?._links?.base ?? '')
      return { id: String(page.id), url: `${base}${page?._links?.webui ?? ''}` }
    },

    async addLabels(pageId, labels) {
      if (!labels.length) return
      await expectOk(
        await req(route`/wiki/rest/api/content/${pageId}/label`, {
          method: 'POST',
          body: JSON.stringify(labels.map((name) => ({ prefix: 'global', name }))),
        }),
        'label the Confluence page',
      )
    },

    async decisionPages(spaceKeys, labels, limit) {
      if (!spaceKeys.length) return { pages: [], wikiBase: '' }
      const cql = [
        'type = page',
        `space in (${spaceKeys.map(cqlString).join(', ')})`,
        ...(labels.length ? [`label in (${labels.map(cqlString).join(', ')})`] : []),
      ].join(' AND ')
      const q = new URLSearchParams({
        cql: `${cql} ORDER BY lastmodified DESC`,
        limit: String(Math.min(limit, 100)),
        expand: 'body.storage,version,history,space',
      })
      const res = await expectOk(await req(route`/wiki/rest/api/content/search?${q}`), 'search Confluence for decision records')
      return { pages: res?.results ?? [], wikiBase: String(res?._links?.base ?? '') }
    },
  }
}
