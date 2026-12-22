import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Command, CornerDownLeft, Flag, FolderKanban, Gavel, Play, Search, Ticket, User, Users, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { searchNow, type SearchResult, type SearchType } from '../../services'
import { ROUTES } from '../../routes'

const TYPE_ICON: Record<SearchType, LucideIcon> = {
  goal: Flag,
  decision: Gavel,
  project: FolderKanban,
  issue: Ticket,
  team: Users,
  person: User,
}

const TYPE_LABEL: Record<SearchType, string> = {
  goal: 'Goals',
  decision: 'Decisions',
  project: 'Projects',
  issue: 'Jira issues',
  team: 'Teams',
  person: 'People',
}

type Item = { id: string; title: string; subtitle: string; ref?: string; icon: LucideIcon; href: string; group: string }

const ACTIONS: Item[] = [
  { id: 'act-sim', title: 'Simulate a delay', subtitle: 'What-if: pick something late and see the cost', icon: Play, href: ROUTES.simulator, group: 'Quick actions' },
  { id: 'act-stalled', title: 'Stalled decisions', subtitle: 'Decisions holding back value', icon: Gavel, href: `${ROUTES.decisions}?tab=stalled`, group: 'Quick actions' },
  { id: 'act-review', title: 'Review suggested links', subtitle: 'Admin → Suggested links', icon: Zap, href: `${ROUTES.admin}?tab=relationships`, group: 'Quick actions' },
]

/** Results shown in the dropdown; Explore has the rest. */
const LIMIT = 8

/**
 * The header search: type to see matching goals, decisions, issues, teams and
 * people; Enter on nothing selected (or "See all") opens Explore with the query.
 * ⌘K / Ctrl+K or "/" focus it from anywhere.
 */
export function HeaderSearch() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(-1)
  const input = useRef<HTMLInputElement>(null)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) {
        e.preventDefault()
        input.current?.focus()
        setOpen(true)
      }
    }
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [])

  const query = q.trim()
  const { items, total } = useMemo(() => {
    if (!query) return { items: ACTIONS, total: 0 }
    const all = searchNow(query.toLowerCase())
    const results = all.slice(0, LIMIT).map(
      (r: SearchResult): Item => ({
        id: r.id,
        title: r.title,
        subtitle: r.subtitle,
        ref: r.ref,
        icon: TYPE_ICON[r.type],
        href: r.type === 'issue' ? `/boards?issue=${r.id}` : r.href,
        group: TYPE_LABEL[r.type],
      }),
    )
    return { items: results, total: all.length }
  }, [query])

  useEffect(() => setIndex(-1), [query])

  const close = () => {
    setOpen(false)
    setIndex(-1)
    input.current?.blur()
  }
  const go = (href: string) => {
    close()
    setQ('')
    navigate(href)
  }
  const exploreHref = `${ROUTES.explore}${query ? `?q=${encodeURIComponent(query)}` : ''}`

  let lastGroup = ''
  return (
    <div ref={root} className="relative w-full max-w-[560px]">
      <label className="relative flex h-10 items-center rounded-full border border-slate-200 bg-surface pr-2 pl-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition focus-within:border-emerald-300 focus-within:ring-4 focus-within:ring-emerald-500/10">
        <Search size={15} className="shrink-0 text-slate-400" aria-hidden />
        <span className="sr-only">Search ImpactMesh</span>
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setOpen(true)
              setIndex((i) => Math.min(items.length - 1, i + 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setIndex((i) => Math.max(-1, i - 1))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              if (items[index]) go(items[index].href)
              else if (query) go(exploreHref)
            } else if (e.key === 'Escape') {
              close()
            }
          }}
          placeholder="Search goals, decisions, Jira issues, teams, people…"
          className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-[13px] text-slate-800 outline-none placeholder:text-slate-400"
          role="combobox"
          aria-expanded={open}
          aria-controls="header-search-list"
          aria-autocomplete="list"
          aria-activedescendant={index >= 0 ? `hs-${index}` : undefined}
        />
        <kbd className="hidden shrink-0 items-center gap-0.5 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 sm:inline-flex">
          <Command size={9} />K
        </kbd>
      </label>

      {open && (
        <div className="animate-fade-up absolute inset-x-0 top-full z-[250] mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-[0_24px_60px_rgba(15,23,42,0.18)]">
          <div id="header-search-list" role="listbox" aria-label="Search results" className="max-h-[56vh] overflow-y-auto p-2">
            {query && items.length === 0 && <p className="px-3 py-6 text-center text-[12.5px] text-slate-500">Nothing matches “{query}”.</p>}
            {items.map((item, i) => {
              const header = item.group !== lastGroup ? item.group : null
              lastGroup = item.group
              const Icon = item.icon
              return (
                <div key={`${item.group}-${item.id}`}>
                  {header && <p className="px-2.5 pt-2 pb-1 text-[10.5px] font-semibold tracking-[0.06em] text-slate-400 uppercase">{header}</p>}
                  <button
                    id={`hs-${i}`}
                    role="option"
                    aria-selected={i === index}
                    type="button"
                    onMouseMove={() => setIndex(i)}
                    onClick={() => go(item.href)}
                    className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left ${i === index ? 'bg-emerald-50' : ''}`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${i === index ? 'bg-surface text-emerald-600' : 'bg-slate-100 text-slate-500'}`}
                    >
                      <Icon size={15} strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        {item.ref && <span className="font-mono text-[11px] text-slate-400">{item.ref}</span>}
                        <span className="truncate text-[13px] font-medium text-slate-800">{item.title}</span>
                      </span>
                      <span className="block truncate text-[11.5px] text-slate-500">{item.subtitle}</span>
                    </span>
                    {i === index && <CornerDownLeft size={13} className="text-emerald-500" />}
                  </button>
                </div>
              )
            })}
          </div>
          <button
            type="button"
            onClick={() => go(exploreHref)}
            className="flex w-full items-center justify-between border-t border-slate-100 px-4 py-2.5 text-[12.5px] font-medium text-emerald-700 hover:bg-emerald-50"
          >
            <span>
              {query
                ? total > LIMIT
                  ? `See all ${total} results in Explore`
                  : 'Open in Explore, with connections'
                : 'Explore everything: goals, decisions, work and people'}
            </span>
            <ArrowRight size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
