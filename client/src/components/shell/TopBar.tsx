import { Link, NavLink, useLocation } from 'react-router-dom'
import { ArrowLeft, Check, ChevronDown, Command, Moon, Search, Sun } from 'lucide-react'
import { Logo } from '../Logo'
import { useAppState } from '../../state/AppState'
import { PERSONAS, PERSONA_ORDER } from '../../state/personas'
import { ROUTES } from '../../routes'
import { Menu, MenuItem } from './Menu'
import { StartGuideButton } from '../../guide/GuidePanel'
import { usePlatform } from '../../forge/Platform'

const TOP_LINKS = [
  { label: 'Brief', to: ROUTES.brief, match: (p: string) => p === ROUTES.brief },
  { label: 'Home', to: ROUTES.home, match: (p: string) => p === ROUTES.home },
  { label: 'Boards', to: ROUTES.boards, match: (p: string) => p.startsWith(ROUTES.boards) },
  {
    label: 'Analysis',
    to: ROUTES.map,
    match: (p: string) => p.startsWith('/dashboard') || p.startsWith(ROUTES.simulator) || p.startsWith(ROUTES.reports) || p.startsWith(ROUTES.explore),
  },
  { label: 'Ask', to: ROUTES.ask, match: (p: string) => p.startsWith(ROUTES.ask) },
  { label: 'Admin', to: ROUTES.admin, match: (p: string) => p.startsWith(ROUTES.admin) },
]

export function TopBar() {
  const { pathname } = useLocation()
  const { persona, personaConfig, setPersona, setPaletteOpen, theme, setTheme } = useAppState()
  const dark = theme === 'dark'
  const { context } = usePlatform()
  const live = context?.mode === 'live'
  const siteName = context?.siteUrl ? context.siteUrl.replace(/^https?:\/\//, '').replace(/\.atlassian\.net\/?$/, '') : null

  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-slate-200/90 bg-surface px-3 sm:px-4">
      <div className="flex items-center gap-2">
        <Link
          to={ROUTES.landing}
          className="mr-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          aria-label="Back to landing page"
        >
          <ArrowLeft size={14} />
          <span className="hidden sm:inline">Back</span>
        </Link>
        <Logo showWordmark variant="light" to={personaConfig.landing} />
        <Menu
          label="Workspace"
          trigger={({ toggle, open }) => (
            <button
              type="button"
              onClick={toggle}
              aria-haspopup="menu"
              aria-expanded={open}
              className="ml-1 hidden items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 sm:inline-flex"
            >
              The Company
              <ChevronDown size={12} />
            </button>
          )}
        >
          {(close) => (
            <>
              <MenuItem active onSelect={close} description="4 teams · Jira, Confluence, Goals">
                The Company
              </MenuItem>
              <p className="px-2.5 py-1.5 text-[11px] text-slate-400">
                {live
                  ? `Live from ${siteName ?? 'this site'} · ${context?.live?.issues ?? 0} Jira issues, ${context?.live?.decisions ?? 0} decisions`
                  : 'Demo workspace — sample data. Turn on live mode in Admin → Connections.'}
              </p>
            </>
          )}
        </Menu>
      </div>

      <nav className="ml-2 hidden items-center gap-0.5 md:flex" aria-label="Primary">
        {TOP_LINKS.map((link) => {
          const active = link.match(pathname)
          return (
            <NavLink
              key={link.label}
              to={link.to}
              aria-current={active ? 'page' : undefined}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                active ? 'bg-slate-100 text-slate-800' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {link.label}
            </NavLink>
          )
        })}
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <span className="hidden lg:inline-flex">
          <StartGuideButton />
        </span>
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-400 transition hover:border-slate-300 hover:text-slate-500 sm:flex"
          aria-label="Search (Command K)"
        >
          <Search size={12} />
          <span className="w-28 text-left">Search</span>
          <kbd className="ml-3 inline-flex items-center gap-0.5 rounded border border-slate-200 bg-surface px-1 py-0.5 font-mono text-[10px] text-slate-400">
            <Command size={9} />K
          </kbd>
        </button>
        <Menu
          label="View as persona"
          align="right"
          width={260}
          trigger={({ toggle, open }) => (
            <button
              type="button"
              onClick={toggle}
              aria-haspopup="menu"
              aria-expanded={open}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
            >
              View as: <span className="font-semibold">{PERSONAS[persona].label}</span>
              <ChevronDown size={12} />
            </button>
          )}
        >
          {(close) => (
            <>
              <p className="px-2.5 pt-1.5 pb-1 font-mono text-[10px] tracking-[0.14em] text-slate-400 uppercase">View as</p>
              {PERSONA_ORDER.map((p) => (
                <MenuItem
                  key={p}
                  active={p === persona}
                  description={PERSONAS[p].emphasis}
                  onSelect={() => {
                    setPersona(p)
                    close()
                  }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {PERSONAS[p].label}
                    {p === persona && <Check size={11} />}
                  </span>
                </MenuItem>
              ))}
              <p className="border-t border-slate-100 px-2.5 pt-1.5 pb-1 text-[10.5px] text-slate-400">
                Changes emphasis, not data.
              </p>
            </>
          )}
        </Menu>
        <button
          type="button"
          onClick={() => setTheme(dark ? 'light' : 'dark')}
          aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-800"
        >
          {dark ? <Sun size={14} /> : <Moon size={14} />}
        </button>
        <div
          className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-white"
          aria-label="Signed in as ImpactMesh demo user"
          role="img"
        >
          IM
        </div>
      </div>
    </header>
  )
}
