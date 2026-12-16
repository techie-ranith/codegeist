/**
 * The slice of Forge's key-value store the app uses, behind an interface so the
 * storage logic can be unit-tested against an in-memory fake that enforces the
 * same limits Forge does.
 */
import { kvs } from '@forge/kvs'

export interface KV {
  get<T>(key: string): Promise<T | undefined>
  set<T>(key: string, value: T): Promise<void>
  delete(key: string): Promise<void>
  /** Missing keys are simply absent from the result. */
  getMany<T = unknown>(keys: string[]): Promise<Map<string, T>>
  setMany(items: { key: string; value: unknown }[]): Promise<void>
}

/** Forge's documented per-value ceiling. Bigger values fail with MAX_SIZE. */
export const MAX_VALUE_BYTES = 240 * 1024
const BATCH = 20

function chunks<T>(xs: T[], n: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n))
  return out
}

export function forgeKv(): KV {
  return {
    get: (key) => kvs.get(key),
    set: (key, value) => kvs.set(key, value),
    delete: (key) => kvs.delete(key),
    async getMany<T>(keys: string[]) {
      const found = new Map<string, T>()
      for (const part of chunks(keys, BATCH)) {
        const res = await kvs.batchGet<T>(part.map((key) => ({ key })))
        for (const item of res.successfulKeys) found.set(item.key, item.value)
        // Unlike kvs.get(), batchGet reports a key that was never written as a
        // failure (e.g. `v1:created` before anyone creates a Jira issue from the
        // app). Don't depend on the exact error code: re-read each failed key on
        // its own. kvs.get() resolves undefined for a missing key and throws only
        // for a real storage error, which then surfaces with its own message.
        for (const f of res.failedKeys) {
          let value: T | undefined
          try {
            value = await kvs.get<T>(f.key)
          } catch (e) {
            throw new Error(`Storage read failed for ${f.key} (${f.error?.code ?? 'unknown'}: ${f.error?.message ?? ''}): ${(e as Error).message}`)
          }
          if (value !== undefined) found.set(f.key, value)
        }
      }
      return found
    },
    async setMany(items) {
      for (const part of chunks(items, BATCH)) {
        const res = await kvs.batchSet(part.map(({ key, value }) => ({ key, value })))
        if (res.failedKeys.length) throw new Error(`Storage write failed for ${res.failedKeys.map((f) => f.key).join(', ')}`)
      }
    },
  }
}

/** In-memory KV for tests. Values are JSON round-tripped and size-checked like Forge's. */
export function memoryKv(initial: Record<string, unknown> = {}): KV & { dump(): Record<string, unknown>; writes: number } {
  const data = new Map<string, string>(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]))
  const store = {
    writes: 0,
    async get<T>(key: string) {
      const raw = data.get(key)
      return raw === undefined ? undefined : (JSON.parse(raw) as T)
    },
    async set<T>(key: string, value: T) {
      const raw = JSON.stringify(value)
      const bytes = Buffer.byteLength(raw)
      if (bytes > MAX_VALUE_BYTES) throw new Error(`MAX_SIZE: ${key} is ${bytes} bytes (limit ${MAX_VALUE_BYTES})`)
      data.set(key, raw)
      store.writes += 1
    },
    async delete(key: string) {
      data.delete(key)
    },
    async getMany<T>(keys: string[]) {
      const out = new Map<string, T>()
      for (const k of keys) {
        const raw = data.get(k)
        if (raw !== undefined) out.set(k, JSON.parse(raw) as T)
      }
      return out
    },
    async setMany(items: { key: string; value: unknown }[]) {
      for (const { key, value } of items) await store.set(key, value)
    },
    dump() {
      return Object.fromEntries([...data].map(([k, v]) => [k, JSON.parse(v)]))
    },
  }
  return store
}
