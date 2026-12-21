import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ChevronRight, Eye, EyeOff, PanelRightClose, PanelRightOpen } from 'lucide-react'
import { MAP_STOPS } from '../../guide/story'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { ContextPanel } from '../IntelligenceMap/ContextPanel'
import { SystemTree } from '../IntelligenceMap/SystemTree'
import { ROUTES } from '../../routes'
import type { Insight } from '../../data/types'
import { StartGuideButton } from '../../guide/GuidePanel'
import { useAppState } from '../../state/AppState'

/** Segmented sub-nav for the module dashboards. */
export function DashboardsSubNav() {
  const { pathname } = useLocation()
  const items = [
    { label: 'Impact map', to: ROUTES.map, active: pathname === ROUTES.map },
    { label: 'Dependencies', to: ROUTES.missionControl, active: pathname.startsWith(ROUTES.missionControl) },
    { label: 'Decisions', to: ROUTES.decisions, active: pathname.startsWith(ROUTES.decisions) },
    { label: 'Value chain', to: ROUTES.impactChain, active: pathname.startsWith(ROUTES.impactChain) },
  ]
  return (
    <div className="flex h-11 shrink-0 items-center gap-3 border-b border-slate-200/90 bg-surface/70 px-4">
      <nav aria-label="Dashboards" className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 p-0.5">
        {items.map((i) => (
          <NavLink
            key={i.to}
            to={i.to}
            aria-current={i.active ? 'page' : undefined}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              i.active ? 'bg-surface text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {i.label}
          </NavLink>
        ))}
      </nav>
      {pathname === ROUTES.map && <ExampleFlowStrip />}
    </div>
  )
}

/** The guided example as a clickable route above the Impact Map. */
function ExampleFlowStrip() {
  const { guideStep, setGuideStep, storyOverlay, setStoryOverlay } = useAppState()
  const navigate = useNavigate()
  return (
    <div className="ml-auto hidden min-w-0 items-center gap-2 md:flex">
      <span className="shrink-0 text-[11px] font-medium text-slate-500">Example flow:</span>
      <ol className="flex min-w-0 items-center gap-0.5 overflow-x-auto" aria-label="Example flow on the map">
        {MAP_STOPS.map((s, i) => {
          const current = guideStep !== null && s.step === guideStep
          return (
            <li key={s.node} className="flex shrink-0 items-center">
              {i > 0 && <ChevronRight size={11} className="text-slate-300" aria-hidden />}
              <button
                type="button"
                title={s.caption()}
                onClick={() => {
                  setStoryOverlay(true)
                  setGuideStep(s.step)
                  navigate(`${ROUTES.map}?node=${s.node}`)
                }}
                className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-medium transition ${
                  current ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-700'
                }`}
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded-full font-mono text-[9.5px] ${
                    current ? 'bg-surface text-emerald-700' : 'bg-emerald-500 text-white'
                  }`}
                >
                  {i + 1}
                </span>
                {s.short}
              </button>
            </li>
          )
        })}
      </ol>
      <button
        type="button"
        onClick={() => setStoryOverlay(!storyOverlay)}
        aria-pressed={storyOverlay}
        title={storyOverlay ? 'Hide the example on the map' : 'Show the example on the map'}
        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-surface px-2 py-1 text-[11px] text-slate-500 hover:text-slate-800"
      >
        {storyOverlay ? <EyeOff size={11} /> : <Eye size={11} />}
        {storyOverlay ? 'Hide on map' : 'Show on map'}
      </button>
      {guideStep === null && <StartGuideButton label="Start tour" />}
    </div>
  )
}

/** Default right context panel: insight cards, mini toolbar and the SYSTEM tree. */
export function RightPanel({
  insights,
  selectedNodeId = null,
  top,
  label,
  showTree = true,
}: {
  insights?: Insight[]
  selectedNodeId?: string | null
  top?: ReactNode
  label?: string
  showTree?: boolean
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      {top && <div className="shrink-0 border-b border-slate-200/80">{top}</div>}
      <div className="min-h-0 flex-[1.15] overflow-hidden">
        <ContextPanel selectedNodeId={selectedNodeId} insights={insights} label={label} />
      </div>
      {showTree && (
        <div className="min-h-0 flex-1 overflow-hidden">
          <SystemTree selectedNodeId={null} />
        </div>
      )}
    </div>
  )
}

/**
 * Page layout: scrollable main column plus the collapsible ~300px context panel.
 * Below 1440px the panel collapses and opens as an overlay.
 */
export function PageFrame({
  children,
  panel,
  subnav,
  fullBleed,
  mainClassName = '',
}: {
  children: ReactNode
  /** Panel content; `false` hides the panel entirely. Defaults to <RightPanel/>. */
  panel?: ReactNode | false
  subnav?: boolean
  fullBleed?: boolean
  mainClassName?: string
}) {
  const narrow = useMediaQuery('(max-width: 1439px)')
  const [open, setOpen] = useState(!narrow)
  const { pathname } = useLocation()
  useEffect(() => setOpen(!narrow), [narrow])
  useEffect(() => {
    if (narrow) setOpen(false)
  }, [pathname, narrow])

  const showPanel = panel !== false
  const content = panel === undefined ? <RightPanel /> : panel

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {subnav && <DashboardsSubNav />}
      <div className="relative flex min-h-0 flex-1">
        <main
          id="main"
          tabIndex={-1}
          className={`relative min-h-0 min-w-0 flex-1 outline-none ${fullBleed ? 'overflow-hidden' : 'overflow-y-auto'} ${mainClassName}`}
        >
          {children}
        </main>
        {showPanel && (
          <>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label={open ? 'Hide context panel' : 'Show context panel'}
              title={open ? 'Hide context panel' : 'Show context panel'}
              className={`absolute top-3 z-40 flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-surface text-slate-500 shadow-sm transition hover:text-slate-800 ${
                open ? (narrow ? 'right-[312px]' : 'right-[312px]') : 'right-3'
              }`}
            >
              {open ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
            </button>
            {open && (
              <aside
                aria-label="Context"
                className={`flex w-[300px] shrink-0 flex-col border-l border-slate-200/90 bg-canvas-subtle ${
                  narrow ? 'absolute inset-y-0 right-0 z-30 shadow-[-12px_0_30px_rgba(15,23,42,0.12)]' : ''
                }`}
              >
                {content}
              </aside>
            )}
          </>
        )}
      </div>
    </div>
  )
}

/** Standard page header used inside PageFrame. */
export function PageHeader({
  label,
  title,
  description,
  actions,
}: {
  label?: string
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4 pr-10">
      <div className="min-w-0">
        {label && <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-slate-500 uppercase">{label}</p>}
        <h1 className="mt-1 text-[22px] font-semibold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-[13px] text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
