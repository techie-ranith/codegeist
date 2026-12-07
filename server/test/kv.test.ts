import { beforeEach, describe, expect, it, vi } from 'vitest'

// forgeKv() against a stubbed @forge/kvs, shaped like the real batch/get API response.
const batchGet = vi.fn()
vi.mock('@forge/kvs', () => ({ kvs: { batchGet: (...a: unknown[]) => batchGet(...a) } }))

const { forgeKv } = await import('../src/storage/kv')

describe('forgeKv.getMany', () => {
  beforeEach(() => batchGet.mockReset())

  it('treats KEY_NOT_FOUND as an absent key, like kvs.get()', async () => {
    batchGet.mockResolvedValue({
      successfulKeys: [{ key: 'v1:rules', value: { stallThresholdDays: 14 } }],
      failedKeys: [{ key: 'v1:created', error: { code: 'KEY_NOT_FOUND', message: 'Key not found' } }],
    })
    const got = await forgeKv().getMany(['v1:rules', 'v1:created'])
    expect([...got.keys()]).toEqual(['v1:rules'])
  })

  it('still fails on a real read error, naming the code', async () => {
    batchGet.mockResolvedValue({
      successfulKeys: [],
      failedKeys: [{ key: 'v1:rules', error: { code: 'INTERNAL_SERVER_ERROR', message: 'boom' } }],
    })
    await expect(forgeKv().getMany(['v1:rules'])).rejects.toThrow(/v1:rules \(INTERNAL_SERVER_ERROR/)
  })
})
