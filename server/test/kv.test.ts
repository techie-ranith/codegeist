import { beforeEach, describe, expect, it, vi } from 'vitest'

// forgeKv() against a stubbed @forge/kvs, shaped like the real batch/get API response.
const batchGet = vi.fn()
const get = vi.fn()
vi.mock('@forge/kvs', () => ({
  kvs: { batchGet: (...a: unknown[]) => batchGet(...a), get: (...a: unknown[]) => get(...a) },
}))

const { forgeKv } = await import('../src/storage/kv')

describe('forgeKv.getMany', () => {
  beforeEach(() => {
    batchGet.mockReset()
    get.mockReset()
  })

  it('treats a never-written key as absent, like kvs.get()', async () => {
    batchGet.mockResolvedValue({
      successfulKeys: [{ key: 'v1:rules', value: { stallThresholdDays: 14 } }],
      failedKeys: [{ key: 'v1:created', error: { code: 'KEY_NOT_FOUND', message: 'Key not found' } }],
    })
    get.mockResolvedValue(undefined)
    const got = await forgeKv().getMany(['v1:rules', 'v1:created'])
    expect([...got.keys()]).toEqual(['v1:rules'])
  })

  it('does not depend on the batch error code: an unfamiliar code for a missing key is still absent', async () => {
    batchGet.mockResolvedValue({
      successfulKeys: [],
      failedKeys: [{ key: 'v1:created', error: { code: 'NOT_FOUND', message: 'nope' } }],
    })
    get.mockResolvedValue(undefined)
    const got = await forgeKv().getMany(['v1:created'])
    expect(got.size).toBe(0)
  })

  it('recovers a value the batch failed to return', async () => {
    batchGet.mockResolvedValue({
      successfulKeys: [],
      failedKeys: [{ key: 'v1:rules', error: { code: 'INTERNAL_SERVER_ERROR', message: 'flaky' } }],
    })
    get.mockResolvedValue({ stallThresholdDays: 14 })
    const got = await forgeKv().getMany(['v1:rules'])
    expect(got.get('v1:rules')).toEqual({ stallThresholdDays: 14 })
  })

  it('still fails on a real read error, naming the code', async () => {
    batchGet.mockResolvedValue({
      successfulKeys: [],
      failedKeys: [{ key: 'v1:rules', error: { code: 'INTERNAL_SERVER_ERROR', message: 'boom' } }],
    })
    get.mockRejectedValue(new Error('boom again'))
    await expect(forgeKv().getMany(['v1:rules'])).rejects.toThrow(/v1:rules \(INTERNAL_SERVER_ERROR/)
  })
})
