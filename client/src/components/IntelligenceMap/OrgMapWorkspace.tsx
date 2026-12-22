import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  LayoutGrid,
  MapPin,
  Search,
  Layers,
  MessageCircle,
  Bot,
  FileText,
  Play,
  ChevronDown,
  Command,
  ArrowLeft,
} from 'lucide-react'
import { NODES, getNode } from './mapData'
import { IsoNode } from './IsoNode'
import { ConnectionLayer } from './ConnectionLayer'
import { StoryOverlay } from './StoryOverlay'
import { MAP_STOPS } from '../../guide/story'

const STORY_NODES = new Set(MAP_STOPS.map((s) => s.node))
import { useAppState } from '../../state/AppState'
import { ContextPanel } from './ContextPanel'
import { SystemTree } from './SystemTree'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { Logo } from '../Logo'

const LEFT_RAIL = [
  { icon: LayoutGrid, label: 'Overview' },
  { icon: MapPin, label: 'Map', active: true },
  { icon: Search, label: 'Search' },
  { icon: Layers, label: 'Layers' },
  { icon: MessageCircle, label: 'Chat' },
  { icon: Bot, label: 'Ask AI' },
  { icon: FileText, label: 'Docs' },
  { icon: Play, label: 'Simulate' },
]

const TOP_LINKS = ['Home', 'Boards', 'Dashboards', 'Ask', 'Admin']

type OrgMapWorkspaceProps = {
  /** Full-page dashboard vs landing preview card */
  variant?: 'fullscreen' | 'embedded'
}

export function OrgMapWorkspace({ variant = 'embedded' }: OrgMapWorkspaceProps) {
  const compact = useMediaQuery('(max-width: 1024px)')
  // `?node=` lets other screens (e.g. the guided example) open the map with a tile selected.
  const [params] = useSearchParams()
  const nodeParam = params.get('node')
  const [selected, setSelected] = useState<string>(nodeParam && getNode(nodeParam) ? nodeParam : variant === 'fullscreen' ? '' : 'projects')
  useEffect(() => {
    if (nodeParam && getNode(nodeParam)) setSelected(nodeParam)
  }, [nodeParam])
  const { storyOverlay: overlayPref, guideStep, setGuideStep } = useAppState()
  // The numbered example only appears while the guided example is running.
  const storyOverlay = overlayPref && guideStep !== null
  const [hovered, setHovered] = useState<string | null>(null)
  const [panelOpen, setPanelOpen] = useState(true)

  const fullscreen = variant === 'fullscreen'
  const activeId = hovered ?? selected

  const highlighted = useMemo(() => {
    const node = NODES.find((n) => n.id === activeId)
    if (!node) return new Set<string>()
    return new Set<string>([node.id, ...node.connections])
  }, [activeId])

  const visibleNodes = useMemo(() => {
    if (!compact) return NODES
    const keep = new Set([
      'projects',
      'strategy',
      'decisions',
      'goals',
      'teams',
      'risk',
      'engine',
      'revenue',
    ])
    return NODES.filter((n) => keep.has(n.id))
  }, [compact])

  const shell = (
    <div
      className={`flex flex-col bg-canvas ${
        fullscreen
          ? 'h-full min-h-0 w-full'
          : 'min-h-[640px] overflow-hidden rounded-2xl border border-slate-200/80 shadow-[0_30px_80px_rgba(0,0,0,0.35)] md:min-h-[720px]'
      }`}
    >
      {/* Top nav — in fullscreen the shared AppShell renders the real, routed top bar */}
      {!fullscreen && (
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-slate-200/90 bg-surface px-3 sm:px-4">
        <div className="flex items-center gap-2">
          {fullscreen && (
            <Link
              to="/"
              className="mr-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
              aria-label="Back to landing"
            >
              <ArrowLeft size={14} />
              <span className="hidden sm:inline">Back</span>
            </Link>
          )}
          <Logo showWordmark variant="light" to={fullscreen ? '/' : '#top'} />
          <button
            type="button"
            className="ml-1 hidden items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 sm:inline-flex"
          >
            The Online Shop
            <ChevronDown size={12} />
          </button>
        </div>

        <nav className="ml-2 hidden items-center gap-0.5 md:flex">
          {TOP_LINKS.map((link) => (
            <span
              key={link}
              className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                link === 'Dashboards'
                  ? 'bg-slate-100 text-slate-800'
                  : 'text-slate-500'
              }`}
            >
              {link}
            </span>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-400 sm:flex">
            <Search size={12} />
            <span>Search</span>
            <kbd className="ml-3 inline-flex items-center gap-0.5 rounded border border-slate-200 bg-surface px-1 py-0.5 text-[10px] text-slate-400">
              <Command size={9} />K
            </kbd>
          </div>
          <button
            type="button"
            className="hidden items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 lg:inline-flex"
          >
            View as: <span className="font-semibold">CTO</span>
            <ChevronDown size={12} />
          </button>
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-white">
            IM
          </div>
        </div>
      </header>
      )}

      <div className="relative flex min-h-0 flex-1">
        {/* Left rail (embedded preview only) */}
        {!fullscreen && (
        <aside className="hidden w-12 shrink-0 flex-col items-center gap-1 border-r border-slate-200/90 bg-surface py-3 sm:flex">
          {LEFT_RAIL.map(({ icon: Icon, label, active }) => (
            <button
              key={label}
              type="button"
              title={label}
              aria-label={label}
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                active
                  ? 'bg-emerald-50 text-emerald-600'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'
              }`}
            >
              <Icon size={17} strokeWidth={1.75} />
            </button>
          ))}
        </aside>
        )}

        {/* Map canvas */}
        <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
          <div
            className="pointer-events-none absolute inset-0 opacity-60"
            style={{
              backgroundImage:
                'radial-gradient(circle, var(--color-slate-300) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
            }}
          />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,color-mix(in_oklab,var(--im-surface)_90%,transparent)_0%,transparent_70%)]" />

          <div
            className={`relative h-full w-full ${
              fullscreen ? 'min-h-0' : 'min-h-[520px] md:min-h-[720px]'
            }`}
            style={{ perspective: '1200px' }}
          >
            <ConnectionLayer activeId={activeId} highlighted={highlighted} />

            {visibleNodes.map((node) => (
              <IsoNode
                key={node.id}
                node={node}
                selected={selected === node.id}
                dimmed={
                  Boolean(activeId) &&
                  !highlighted.has(node.id) &&
                  !(fullscreen && storyOverlay && !hovered && STORY_NODES.has(node.id))
                }
                onSelect={setSelected}
                onHover={setHovered}
              />
            ))}

            {/* Guided example drawn on the map (full dashboard only) */}
            {fullscreen && storyOverlay && (
              <StoryOverlay
                activeStep={guideStep}
                onSelect={(node, step) => {
                  setSelected(node)
                  setGuideStep(step)
                }}
              />
            )}
          </div>

          <button
            type="button"
            hidden={fullscreen}
            className="absolute right-3 bottom-3 z-40 rounded-full bg-surface px-3 py-2 text-xs font-medium text-slate-700 shadow-md lg:hidden"
            onClick={() => setPanelOpen((v) => !v)}
          >
            {panelOpen ? 'Hide panel' : 'Show context'}
          </button>
        </div>

        {/* Right panels (the landing-page preview only; the app's map stays uncluttered) */}
        {!fullscreen && (
        <aside
          className={`flex w-full shrink-0 flex-col border-l border-slate-200/90 bg-canvas-subtle lg:w-[320px] ${
            panelOpen ? 'flex' : 'hidden lg:flex'
          } ${
            compact && !fullscreen
              ? 'max-h-[420px] border-t lg:max-h-none lg:border-t-0'
              : compact && fullscreen
                ? 'absolute inset-x-0 bottom-0 z-30 max-h-[45%] border-t shadow-[0_-8px_30px_rgba(15,23,42,0.12)] lg:static lg:max-h-none lg:shadow-none'
                : ''
          }`}
        >
          <div className="min-h-0 flex-[1.15] overflow-hidden">
            <ContextPanel
              selectedNodeId={selected}
              onSelectNode={setSelected}
            />
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <SystemTree selectedNodeId={selected} />
          </div>
        </aside>
        )}
      </div>
    </div>
  )

  return shell
}
