import { Check, ChevronDown, Menu as MenuIcon, Moon, Sun } from 'lucide-react'
import { Logo } from '../Logo'
import { useAppState } from '../../state/AppState'
import { PERSONAS, PERSONA_ORDER } from '../../state/personas'
import { Menu, MenuItem } from './Menu'
import { HeaderSearch } from './HeaderSearch'
import { StartGuideButton } from '../../guide/GuidePanel'
import { usePlatform } from '../../forge/Platform'
import { getPerson } from '../../services'

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

/**
 * The header: search in the middle, the user's controls on the right. Navigation
 * lives in the sidebar; below `md` the menu button opens it as a drawer.
 */
export function TopBar({ onOpenNav }: { onOpenNav: () => void }) {
  const { persona, personaConfig, setPersona, theme, setTheme } = useAppState()
  const dark = theme === 'dark'
  const { context } = usePlatform()
  // In Jira this is the signed-in person; in the web demo, the persona being viewed.
  const name = context?.displayName ?? getPerson(personaConfig.personId)?.name ?? PERSONAS[persona].title

  return (
    <header className="grid h-16 shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 sm:px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)_minmax(0,1fr)]">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenNav}
          aria-label="Open navigation"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-surface text-slate-600 md:hidden"
        >
          <MenuIcon size={17} />
        </button>
        <span className="md:hidden">
          <Logo showWordmark={false} variant="light" to={personaConfig.landing} />
        </span>
      </div>

      <div className="flex justify-center">
        <HeaderSearch />
      </div>

      <div className="flex items-center justify-end gap-2">
        <span className="hidden 2xl:inline-flex">
          <StartGuideButton />
        </span>
        <button
          type="button"
          onClick={() => setTheme(dark ? 'light' : 'dark')}
          aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-surface text-slate-500 transition hover:text-slate-800"
        >
          {dark ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        <Menu
          label="View as persona"
          align="right"
          width={270}
          trigger={({ toggle, open }) => (
            <button
              type="button"
              onClick={toggle}
              aria-haspopup="menu"
              aria-expanded={open}
              className="flex h-10 items-center gap-2.5 rounded-full border border-slate-200 bg-surface py-1 pr-3 pl-1 transition hover:border-slate-300"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-semibold text-white" aria-hidden>
                {initials(name)}
              </span>
              <span className="hidden min-w-0 text-left leading-tight whitespace-nowrap sm:block">
                <span className="block max-w-[140px] truncate text-[12.5px] font-semibold text-slate-800">{name}</span>
                <span className="block text-[11px] text-slate-500">Viewing as {PERSONAS[persona].label}</span>
              </span>
              <ChevronDown size={14} className="text-slate-400" />
            </button>
          )}
        >
          {(close) => (
            <>
              <p className="px-2.5 pt-1.5 pb-1 text-[10.5px] font-semibold tracking-[0.06em] text-slate-400 uppercase">View as</p>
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
              <p className="border-t border-slate-100 px-2.5 pt-1.5 pb-1 text-[10.5px] text-slate-400">Changes what leads on each page, not the data.</p>
            </>
          )}
        </Menu>
      </div>
    </header>
  )
}
