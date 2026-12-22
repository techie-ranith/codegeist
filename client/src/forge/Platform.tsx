/**
 * Where the app is running, who the user is, and what they may do.
 *
 * Web build (Vercel demo): nothing to boot, every capability allowed — the demo
 * behaves exactly as it always has, and the persona switcher only changes emphasis.
 *
 * Forge build: boots the workspace from the resolvers before rendering anything
 * (so no screen ever flashes seed data), then exposes the user's REAL capabilities,
 * resolved server-side from their Atlassian account. Controls use `can()` to hide
 * actions the user lacks; the resolvers enforce the same matrix regardless.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ErrorState, PageSkeleton } from '../components/ui/States'
import type { CapabilityKey } from '../state/personas'
import type { AppContext, Mount, SavedScenario } from './bridge'

const FORGE = import.meta.env.MODE === 'forge'
// The dynamic import is dead code in the web build, so @forge/bridge never ships there.
const loadBridge = () => (FORGE ? import('./bridge') : Promise.reject(new Error('Not running in Forge')))

export type Platform = {
  forge: boolean
  context: AppContext | null
  mount: Mount
  /** Saved scenarios loaded from the server (Forge) — null means "use local storage". */
  scenarios: SavedScenario[] | null
  rovo: boolean
  can: (cap: CapabilityKey) => boolean
  openExternal: (url: string) => void
  /** Re-pulls the workspace; `fresh` bypasses the live Jira/Confluence cache. */
  refresh: (fresh?: boolean) => Promise<void>
  /** Calls a resolver (Forge only). */
  call: <T>(key: string, payload?: unknown) => Promise<T>
  /** Opens Rovo chat on the ImpactMesh Impact Analyst agent, optionally with a question. Rejects if Rovo can't open. */
  openInRovo: (prompt?: string) => Promise<void>
}

const WEB: Platform = {
  forge: false,
  context: null,
  mount: { type: 'web' },
  scenarios: null,
  rovo: false,
  can: () => true,
  openExternal: (url) => {
    window.open(url, '_blank', 'noopener,noreferrer')
  },
  refresh: async () => {},
  call: () => Promise.reject(new Error('Server calls are only available in the Forge app.')),
  openInRovo: () => Promise.reject(new Error('Rovo is only available in the Forge app.')),
}

const Ctx = createContext<Platform>(WEB)

export function usePlatform(): Platform {
  return useContext(Ctx)
}

/** True if the current user may do this. Always true in the web demo. */
export function useCan(cap: CapabilityKey): boolean {
  return useContext(Ctx).can(cap)
}

type Booted = { context: AppContext; mount: Mount; scenarios: SavedScenario[]; rovo: boolean }

export function PlatformProvider({ children }: { children: ReactNode }) {
  if (!FORGE) return <Ctx.Provider value={WEB}>{children}</Ctx.Provider>
  return <ForgePlatform>{children}</ForgePlatform>
}

function ForgePlatform({ children }: { children: ReactNode }) {
  const [booted, setBooted] = useState<Booted | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    setError(null)
    loadBridge()
      .then(async (b) => {
        const [{ context, snapshot, mount }, rovo] = await Promise.all([b.boot(), b.rovoAvailable()])
        if (alive) setBooted({ context, mount, scenarios: snapshot.scenarios, rovo })
      })
      .catch((e: unknown) => alive && setError(e instanceof Error ? e : new Error(String(e))))
    return () => {
      alive = false
    }
  }, [attempt])

  const refresh = useCallback(
    async (fresh = false) => {
      if (!booted) return
      const b = await loadBridge()
      const { context, snapshot } = await b.refresh(fresh)
      setBooted((cur) => (cur ? { ...cur, context, scenarios: snapshot.scenarios } : cur))
    },
    [booted],
  )

  const value = useMemo<Platform | null>(() => {
    if (!booted) return null
    const caps = new Set(booted.context.capabilities)
    return {
      forge: true,
      context: booted.context,
      mount: booted.mount,
      scenarios: booted.scenarios,
      rovo: booted.rovo,
      can: (cap) => caps.has(cap),
      openExternal: (url) => {
        void loadBridge().then((b) => b.openExternal(url))
      },
      refresh,
      call: async <T,>(key: string, payload?: unknown) => (await loadBridge()).call<T>(key, payload),
      openInRovo: async (prompt) => (await loadBridge()).openInRovo(prompt),
    }
  }, [booted, refresh])

  if (error) {
    return (
      <div className="p-6">
        <ErrorState title="ImpactMesh couldn’t load" error={error} onRetry={() => setAttempt((n) => n + 1)} />
      </div>
    )
  }
  if (!value) {
    return (
      <div className="p-6" aria-busy="true">
        <PageSkeleton />
      </div>
    )
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
