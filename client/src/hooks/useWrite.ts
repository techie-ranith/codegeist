import { useCallback } from 'react'
import { useToast } from '../components/ui'

/**
 * Runs a write and reports failure in a toast.
 *
 * Writes are optimistic: the change shows immediately and is rolled back if the
 * server refuses it. Without this, a refusal ("You need permission to…", a missing
 * Confluence space, a network blip) would undo the change silently. Resolver
 * messages are written for people, so they're shown as-is.
 *
 * @returns true if the write succeeded. `onSuccess` gets the write's result.
 */
export function useWrite() {
  const toast = useToast()
  return useCallback(
    async <T>(write: () => Promise<T>, opts: { onSuccess?: (result: T) => void; failureTitle?: string } = {}): Promise<boolean> => {
      let result: T
      try {
        result = await write()
      } catch (e) {
        toast({ tone: 'error', title: opts.failureTitle ?? 'That didn’t save', body: e instanceof Error ? e.message : String(e) })
        return false
      }
      opts.onSuccess?.(result)
      return true
    },
    [toast],
  )
}
