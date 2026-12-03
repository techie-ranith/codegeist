import { useCallback, useEffect, useState } from 'react'
import { useStoreVersion } from '../services/store'

export type AsyncState<T> = {
  data: T | undefined
  loading: boolean
  error: Error | undefined
  reload: () => void
}

/**
 * Runs an async service call, re-running when deps change or mock data is mutated.
 * Keeps the previous data while refetching after a mutation so the UI doesn't flash.
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const version = useStoreVersion()
  const [nonce, setNonce] = useState(0)
  const [state, setState] = useState<{ data?: T; loading: boolean; error?: Error; key: string }>({
    loading: true,
    key: '',
  })
  const key = JSON.stringify(deps)

  useEffect(() => {
    let alive = true
    setState((s) => ({ ...s, loading: s.key !== key || s.data === undefined, error: undefined }))
    fn().then(
      (data) => alive && setState({ data, loading: false, key }),
      (error: unknown) =>
        alive &&
        setState({ loading: false, error: error instanceof Error ? error : new Error(String(error)), key }),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version, nonce])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  return { data: state.data, loading: state.loading, error: state.error, reload }
}
