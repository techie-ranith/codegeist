import { Fragment, useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useSearchParams } from 'react-router-dom'
import {
  BarChart3,
  ChevronDown,
  FileText,
  KanbanSquare,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Logo } from '../Logo'
import { StartGuideButton } from '../../guide/GuidePanel'
import { usePlatform } from '../../forge/Platform'
import { useAppState } from '../../state/AppState'
import { ADMIN_SECTIONS, ROUTES, isAnalysisPath, type AdminTab } from '../../routes'

type Item = { icon: LucideIcon; label: string; to: string; active: (pathname: string) => boolean }

const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: 'Menu',
    items: [
      { icon: LayoutGrid, label: 'Overview', to: ROUTES.home, active: (p) => p.startsWith(ROUTES.home) },
      { icon: KanbanSquare, label: 'Work', to: ROUTES.boards, active: (p) => p.startsWith(ROUTES.boards) },
    ],
  },
  {
    label: 'Analysis',
    items: [
      { icon: BarChart3, label: 'Analysis', to: ROUTES.decisions, active: isAnalysisPath },
      { icon: FileText, label: 'Reports', to: ROUTES.reports, active: (p) => p.startsWith(ROUTES.reports) },
    ],
  },
]

const ITEM = 'group relative flex h-10 items-center rounded-xl text-[13px] font-medium transition'
const ACTIVE = 'bg-emerald-600 text-white shadow-[0_6px_16px_-6px_rgba(5,150,105,0.55)]'
const IDLE = 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'

/**
 * The app's navigation: Overview and Work, the Analysis page and Reports, and the
 * Admin sections as a dropdown. Expanded it shows labels and section headings;
 * collapsed it is an icon rail with tooltips. Below `md` it is a drawer.
 */
export function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  const { railExpanded, setRailExpanded } = useAppState()

  return (
    <>
      <aside
        aria-label="Sections"
        className={`hidden shrink-0 py-3 pl-3 transition-[width] duration-200 ease-out md:flex ${railExpanded ? 'w-[244px]' : 'w-[84px]'}`}
      >
        <Panel expanded={railExpanded} onToggle={() => setRailExpanded(!railExpanded)} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-[300] md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-scrim/30 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
          <div className="animate-fade-up absolute inset-y-0 left-0 flex w-[264px] p-3">
            <Panel expanded onClose={onClose} />
          </div>
        </div>
      )}
    </>
  )
}

function Panel({ expanded, onToggle, onClose }: { expanded: boolean; onToggle?: () => void; onClose?: () => void }) {
  const { pathname } = useLocation()
  const { personaConfig } = useAppState()
  const { context } = usePlatform()
  const live = context?.mode === 'live' && !context.liveError

  return (
    <nav
      aria-label="Primary"
      className="flex min-h-0 w-full flex-col rounded-2xl border border-slate-200/80 bg-surface p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)]"
    >
      <div className={`flex items-center ${expanded ? 'justify-between px-1.5' : 'justify-center'}`}>
        <Logo showWordmark={expanded} variant="light" to={personaConfig.landing} />
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close navigation" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
            <X size={16} />
          </button>
        )}
      </div>
      {expanded && (
        <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2">
          <p className="truncate text-[12.5px] font-semibold text-slate-800">The Online Shop</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
            <span className={`h-1.5 w-1.5 rounded-full ${live ? 'bg-emerald-500' : 'bg-sky-400'}`} aria-hidden />
            {live ? 'Live Jira & Confluence' : 'Sample data'}
          </p>
        </div>
      )}

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
        {GROUPS.map((g) => (
          <Fragment key={g.label}>
            <GroupLabel label={g.label} expanded={expanded} />
            <ul className="space-y-1">
              {g.items.map((item) => (
                <li key={item.label}>
                  <NavItem item={item} active={item.active(pathname)} expanded={expanded} />
                </li>
              ))}
            </ul>
          </Fragment>
        ))}
        <GroupLabel label="Admin" expanded={expanded} />
        <AdminItem expanded={expanded} />
      </div>

      {expanded && (
        <div className="relative mt-3 overflow-hidden rounded-2xl bg-ink p-4 text-white [@media(max-height:760px)]:hidden">
          <div className="pointer-events-none absolute -top-8 -right-8 h-28 w-28 rounded-full bg-emerald-500/25 blur-2xl" aria-hidden />
          <p className="relative text-[13.5px] font-semibold">See it in action</p>
          <p className="relative mt-1 text-[11.5px] leading-snug text-white/70">Follow one late decision from Confluence to its cost, step by step.</p>
          <div className="relative mt-3 [&_button]:w-full [&_button]:justify-center [&_button]:bg-emerald-600 [&_button]:hover:bg-emerald-700">
            <StartGuideButton variant="primary" label="Start the example" />
          </div>
        </div>
      )}

      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
          title={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
          className={`${ITEM} mt-2 ${IDLE} ${expanded ? 'w-full gap-3 px-3' : 'w-10 justify-center self-center'}`}
        >
          {expanded ? <PanelLeftClose size={17} strokeWidth={1.75} /> : <PanelLeftOpen size={17} strokeWidth={1.75} />}
          {expanded && <span>Collapse</span>}
        </button>
      )}
    </nav>
  )
}

function GroupLabel({ label, expanded }: { label: string; expanded: boolean }) {
  return expanded ? (
    <p className="mt-4 mb-1.5 px-3 text-[10.5px] font-semibold tracking-[0.08em] text-slate-400 uppercase">{label}</p>
  ) : (
    <hr className="mx-auto my-3 w-6 border-slate-200" aria-label={label} />
  )
}

function NavItem({ item, active, expanded }: { item: Item; active: boolean; expanded: boolean }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      aria-label={expanded ? undefined : item.label}
      aria-current={active ? 'page' : undefined}
      className={`${ITEM} ${expanded ? 'w-full gap-3 px-3' : 'mx-auto w-10 justify-center'} ${active ? ACTIVE : IDLE}`}
    >
      <Icon size={17} strokeWidth={1.9} className="shrink-0" />
      {expanded ? <span className="truncate">{item.label}</span> : <Tooltip label={item.label} />}
    </NavLink>
  )
}

/** Admin with its sections as a dropdown. Collapsed, it is a single link to the admin page. */
function AdminItem({ expanded }: { expanded: boolean }) {
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const platform = usePlatform()
  const onAdmin = pathname.startsWith(ROUTES.admin)
  const current = (params.get('tab') as AdminTab | null) ?? 'sources'
  const [open, setOpen] = useState(onAdmin)
  useEffect(() => {
    if (onAdmin) setOpen(true)
  }, [onAdmin])

  const sections = ADMIN_SECTIONS.filter((s) => !('forgeOnly' in s) || platform.forge)

  if (!expanded) {
    return (
      <Link
        to={ROUTES.admin}
        aria-label="Admin"
        aria-current={onAdmin ? 'page' : undefined}
        className={`${ITEM} mx-auto w-10 justify-center ${onAdmin ? ACTIVE : IDLE}`}
      >
        <Settings size={17} strokeWidth={1.9} />
        <Tooltip label="Admin" />
      </Link>
    )
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="admin-sections"
        className={`${ITEM} w-full gap-3 px-3 ${onAdmin && !open ? ACTIVE : onAdmin ? 'text-slate-900 hover:bg-slate-100' : IDLE}`}
      >
        <Settings size={17} strokeWidth={1.9} className="shrink-0" />
        <span className="flex-1 text-left">Admin</span>
        <ChevronDown size={15} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul id="admin-sections" className="mt-1 ml-[22px] space-y-0.5 border-l border-slate-200 pl-3">
          {sections.map((s) => {
            const active = onAdmin && current === s.tab
            return (
              <li key={s.tab}>
                <Link
                  to={`${ROUTES.admin}?tab=${s.tab}`}
                  aria-current={active ? 'page' : undefined}
                  className={`flex h-8 items-center rounded-lg px-2.5 text-[12.5px] font-medium transition ${
                    active ? 'bg-emerald-50 text-emerald-700' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                  }`}
                >
                  {s.label}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function Tooltip({ label }: { label: string }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute left-full z-[80] ml-3 rounded-md bg-ink px-2 py-1 text-[11px] font-medium whitespace-nowrap text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      {label}
    </span>
  )
}
