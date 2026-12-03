/**
 * React binding for the workspace store. The state container itself lives in
 * `store.core.ts`, which is pure so the Forge resolver bundle can run it too.
 */
import { useSyncExternalStore } from 'react'
import { getVersion, subscribe } from './store.core'

export * from './store.core'

/** Re-renders when workspace data changes. */
export function useStoreVersion(): number {
  return useSyncExternalStore(subscribe, getVersion, getVersion)
}
