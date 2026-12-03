/**
 * Errors that cross the resolver boundary.
 *
 * Forge flattens anything a resolver throws into a generic invocation failure, so
 * every resolver instead returns an envelope — `{ ok: true, data }` or
 * `{ ok: false, error: { code, message } }` — and the client bridge turns a
 * failed envelope back into a thrown error the UI can show verbatim.
 */
import { NotFoundError, ValidationError } from './shared/services/index'

export type ErrorCode = 'FORBIDDEN' | 'NOT_FOUND' | 'BAD_REQUEST' | 'CONFIG' | 'UPSTREAM' | 'INTERNAL'

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly status?: number,
  ) {
    super(message)
    this.name = 'AppError'
  }
}

export const forbidden = (message: string) => new AppError('FORBIDDEN', message)
export const badRequest = (message: string) => new AppError('BAD_REQUEST', message)
export const notConfigured = (message: string) => new AppError('CONFIG', message)

export type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: ErrorCode; message: string } }

/** Maps any thrown value to a safe, user-presentable error. Unknown errors never leak internals. */
export function toEnvelopeError(e: unknown): { code: ErrorCode; message: string } {
  if (e instanceof AppError) return { code: e.code, message: e.message }
  if (e instanceof NotFoundError) return { code: 'NOT_FOUND', message: e.message }
  if (e instanceof ValidationError) return { code: 'BAD_REQUEST', message: e.message }
  return { code: 'INTERNAL', message: 'Something went wrong in ImpactMesh. The details are in the app logs.' }
}

export async function envelope<T>(fn: () => Promise<T> | T, log: (e: unknown) => void = console.error): Promise<Envelope<T>> {
  try {
    return { ok: true, data: await fn() }
  } catch (e) {
    const error = toEnvelopeError(e)
    if (error.code === 'INTERNAL' || error.code === 'UPSTREAM') log(e)
    return { ok: false, error }
  }
}
