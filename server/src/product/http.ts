/**
 * Shared response handling for Jira and Confluence calls.
 */
import { AppError } from '../errors'

export type ProductResponse = {
  ok: boolean
  status: number
  json(): Promise<any>
  text(): Promise<string>
}

/** Pulls the human-readable part out of an Atlassian error body. */
export function atlassianMessage(body: unknown): string | undefined {
  if (!body || typeof body !== 'object') return undefined
  const b = body as Record<string, any>
  const parts: string[] = []
  if (Array.isArray(b.errorMessages)) parts.push(...b.errorMessages)
  if (b.errors && typeof b.errors === 'object') {
    for (const [field, msg] of Object.entries(b.errors)) parts.push(`${field}: ${String(msg)}`)
  }
  if (typeof b.message === 'string') parts.push(b.message)
  if (Array.isArray(b.errors)) for (const e of b.errors) if (e?.title) parts.push(String(e.title))
  return parts.length ? parts.join('; ') : undefined
}

export async function expectOk<T = any>(res: ProductResponse, what: string): Promise<T> {
  if (res.ok) {
    if (res.status === 204) return undefined as T
    const text = await res.text()
    return (text ? JSON.parse(text) : undefined) as T
  }
  let detail: string | undefined
  try {
    detail = atlassianMessage(JSON.parse(await res.text()))
  } catch {
    /* non-JSON error body */
  }
  if (res.status === 401 || res.status === 403) {
    throw new AppError('FORBIDDEN', `You don't have permission to ${what}${detail ? ` (${detail})` : ''}.`, res.status)
  }
  if (res.status === 404) throw new AppError('NOT_FOUND', `Couldn't ${what}: not found${detail ? ` (${detail})` : ''}.`, 404)
  if (res.status === 400) throw new AppError('BAD_REQUEST', `Couldn't ${what}${detail ? `: ${detail}` : ''}.`, 400)
  throw new AppError('UPSTREAM', `Atlassian returned ${res.status} while trying to ${what}${detail ? `: ${detail}` : ''}.`, res.status)
}
