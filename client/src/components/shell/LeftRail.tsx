import { Fragment } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAppState } from '../../state/AppState'
import {
  Bot,
  Briefcase,
  FileText,
  Layers,
  LayoutGrid,
  MapPin,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Search,
} from 'lucide-react'
import { ROUTES } from '../../routes'

type Item = { icon: typeof Bot; label: string; to: string; divider?: string }

/** Answers first; the analysis behind them sits below the divider. */
const ITEMS: Item[] = [
  { icon: Briefcase, label: 'Executive brief', to: ROUTES.brief },
  { icon: LayoutGrid, label: 'Home', to: ROUTES.home },
  { icon: Bot, label: 'Ask', to: ROUTES.ask },
  { icon: FileText, label: 'Reports', to: ROUTES.reports },
  { icon: Play, label: 'What-if simulator', to: ROUTES.simulator, divider: 'Analysis' },
  { icon: Layers, label: 'Dependencies', to: ROUTES.missionControl },
  { icon: MessageCircle, label: 'Decisions', to: ROUTES.decisions },
  { icon: MapPin, label: 'Impact map', to: ROUTES.map },
  { icon: Search, label: 'Explore', to: ROUTES.explore },
]

export function LeftRail() {
  const { pathname } = useLocation()
  const { railExpanded: expanded, setRailExpanded } = useAppState()
  const toggle = () => setRailExpanded(!expanded)

  return (
    <nav
      aria-label="Sections"
      className={`hidden shrink-0 flex-col gap-1 border-r border-slate-200/90 bg-surface py-3 transition-[width] duration-200 ease-out sm:flex ${
        expanded ? 'w-52 px-2' : 'w-12 items-center'
      }`}
    >
      {ITEMS.map(({ icon: Icon, label, to, divider }) => {
        const active = to === ROUTES.map ? pathname === to : pathname.startsWith(to)
        return (
          <Fragment key={label}>
            {divider &&
              (expanded ? (
                <p className="mt-3 mb-1 px-2.5 font-mono text-[10px] font-medium tracking-[0.14em] text-slate-400 uppercase">{divider}</p>
              ) : (
                <hr className="my-2 w-6 border-slate-200" aria-label={divider} />
              ))}
            <NavLink
              to={to}
              aria-label={expanded ? undefined : label}
              aria-current={active ? 'page' : undefined}
              className={`group relative flex h-9 items-center rounded-xl transition ${
                expanded ? 'w-full gap-2.5 px-2.5' : 'w-9 justify-center'
              } ${active ? 'bg-emerald-50 text-emerald-600' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'}`}
            >
              <Icon size={17} strokeWidth={1.75} className="shrink-0" />
              {expanded ? (
                <span className={`truncate text-[13px] font-medium ${active ? 'text-emerald-700' : 'text-slate-600'}`}>{label}</span>
              ) : (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute left-full z-[80] ml-2 rounded-md bg-ink px-2 py-1 text-[11px] font-medium whitespace-nowrap text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  {label}
                </span>
              )}
            </NavLink>
          </Fragment>
        )
      })}

      <button
        type="button"
        onClick={toggle}
        aria-expanded={expanded}
        aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
        title={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
        className={`mt-auto flex h-9 items-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 ${
          expanded ? 'w-full gap-2.5 px-2.5' : 'w-9 justify-center'
        }`}
      >
        {expanded ? <PanelLeftClose size={17} strokeWidth={1.75} /> : <PanelLeftOpen size={17} strokeWidth={1.75} />}
        {expanded && <span className="text-[13px] font-medium text-slate-500">Collapse</span>}
      </button>
    </nav>
  )
}
