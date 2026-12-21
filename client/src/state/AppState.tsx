import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Persona } from '../data/types'
import { PERSONAS, type PersonaConfig } from './personas'
import { usePlatform } from '../forge/Platform'

export type SavedScenario = {
  id: string
  name: string
  targetId: string
  days: number
  includeAi: boolean
  savedAt: string
}

type AppState = {
  persona: Persona
  personaConfig: PersonaConfig
  setPersona: (p: Persona) => void
  paletteOpen: boolean
  setPaletteOpen: (v: boolean) => void
  scenarios: SavedScenario[]
  saveScenario: (s: Omit<SavedScenario, 'id' | 'savedAt'>) => SavedScenario
  deleteScenario: (id: string) => void
  /** Guided real-world example: current step index, or null when closed. */
  guideStep: number | null
  setGuideStep: (step: number | null) => void
  guideMinimized: boolean
  setGuideMinimized: (v: boolean) => void
  railExpanded: boolean
  setRailExpanded: (v: boolean) => void
  /** Colour mode for the app. Light unless the user switched it; remembered per browser. */
  theme: Theme
  setTheme: (t: Theme) => void
  /** Show the example flow drawn on the Impact Map. */
  storyOverlay: boolean
  setStoryOverlay: (v: boolean) => void
}

export type Theme = 'light' | 'dark'

const Ctx = createContext<AppState | null>(null)

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage unavailable: state still works for this session */
  }
}

const DEFAULT_SCENARIOS: SavedScenario[] = [
  { id: 'sc-erp', name: 'ERP cutover · 15 days', targetId: 'e-erp-core', days: 15, includeAi: true, savedAt: '2026-11-02' },
  { id: 'sc-auth', name: 'Auth rewrite · 2 weeks', targetId: 'e-auth', days: 14, includeAi: true, savedAt: '2026-11-05' },
]

export function AppStateProvider({ children }: { children: ReactNode }) {
  const platform = usePlatform()
  const [persona, setPersonaState] = useState<Persona>(() => {
    // First visit: start as the user's real ImpactMesh role, else as the CFO.
    const role = platform.context?.role
    const fallback: Persona = role && role in PERSONAS ? (role as Persona) : 'cfo'
    const p = read<string>('im.persona', fallback)
    return p in PERSONAS ? (p as Persona) : fallback
  })
  const [paletteOpen, setPaletteOpen] = useState(false)
  // Forge: scenarios are per-user server data, loaded with the workspace. Web: local storage.
  const [scenarios, setScenarios] = useState<SavedScenario[]>(() => platform.scenarios ?? read('im.scenarios', DEFAULT_SCENARIOS))

  const setPersona = useCallback((p: Persona) => {
    setPersonaState(p)
    write('im.persona', p)
  }, [])

  useEffect(() => {
    if (!platform.forge) write('im.scenarios', scenarios)
  }, [scenarios, platform.forge])

  /** Applies locally at once; in Forge, persists and adopts the server's list (or rolls back). */
  const persist = useCallback(
    (key: 'scenarios.save' | 'scenarios.delete', payload: unknown, before: SavedScenario[]) => {
      if (!platform.forge) return
      platform.call<SavedScenario[]>(key, payload).then(setScenarios, (e: unknown) => {
        console.error('Saving scenarios failed', e)
        setScenarios(before)
      })
    },
    [platform],
  )

  // Updaters must stay pure (strict mode runs them twice), so the server call happens
  // outside them, against the latest list kept in a ref.
  const scenariosRef = useRef(scenarios)
  scenariosRef.current = scenarios

  const saveScenario = useCallback(
    (s: Omit<SavedScenario, 'id' | 'savedAt'>) => {
      const saved: SavedScenario = { ...s, id: `sc-${Date.now().toString(36)}`, savedAt: new Date().toISOString().slice(0, 10) }
      const before = scenariosRef.current
      const next = [saved, ...before]
      scenariosRef.current = next
      setScenarios(next)
      persist('scenarios.save', { scenario: saved }, before)
      return saved
    },
    [persist],
  )

  const deleteScenario = useCallback(
    (id: string) => {
      const before = scenariosRef.current
      const next = before.filter((x) => x.id !== id)
      scenariosRef.current = next
      setScenarios(next)
      persist('scenarios.delete', { id }, before)
    },
    [persist],
  )

  const [guideStep, setGuideStepState] = useState<number | null>(() => read<number | null>('im.guide.step', null))
  const [guideMinimized, setGuideMinimized] = useState(false)
  const setGuideStep = useCallback((step: number | null) => {
    setGuideStepState(step)
    if (step !== null) setGuideMinimized(false)
    write('im.guide.step', step)
  }, [])

  const [railExpanded, setRailExpandedState] = useState(() => read<boolean>('im.rail.expanded.v2', false))
  const setRailExpanded = useCallback((v: boolean) => {
    setRailExpandedState(v)
    write('im.rail.expanded.v2', v)
  }, [])

  const [theme, setThemeState] = useState<Theme>(() => (read<string>('im.theme', 'light') === 'dark' ? 'dark' : 'light'))
  const setTheme = useCallback((t: Theme) => {
    setThemeState(t)
    write('im.theme', t)
  }, [])
  // Layout effect so the class lands before paint: no flash of the other mode.
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  const [storyOverlay, setStoryOverlayState] = useState(() => read<boolean>('im.story.overlay', true))
  const setStoryOverlay = useCallback((v: boolean) => {
    setStoryOverlayState(v)
    write('im.story.overlay', v)
  }, [])

  const value = useMemo<AppState>(
    () => ({
      persona,
      personaConfig: PERSONAS[persona],
      setPersona,
      paletteOpen,
      setPaletteOpen,
      scenarios,
      saveScenario,
      deleteScenario,
      guideStep,
      setGuideStep,
      guideMinimized,
      setGuideMinimized,
      railExpanded,
      setRailExpanded,
      theme,
      setTheme,
      storyOverlay,
      setStoryOverlay,
    }),
    [
      persona,
      setPersona,
      paletteOpen,
      scenarios,
      saveScenario,
      deleteScenario,
      guideStep,
      setGuideStep,
      guideMinimized,
      railExpanded,
      setRailExpanded,
      theme,
      setTheme,
      storyOverlay,
      setStoryOverlay,
    ],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAppState(): AppState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAppState must be used inside AppStateProvider')
  return v
}
