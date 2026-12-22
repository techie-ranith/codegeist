import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, CornerDownLeft, Flag, FolderKanban, Gavel, Play, Search, Ticket, User, Users, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useAppState } from '../../state/AppState'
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
  { id: 'act-sim', title: 'Simulate a delay…', subtitle: 'Open the Impact Simulator', icon: Play, href: ROUTES.simulator, group: 'Quick actions' },
  { id: 'act-dec', title: 'Open decision…', subtitle: 'Browse DecisionOS', icon: Gavel, href: ROUTES.decisions, group: 'Quick actions' },
  { id: 'act-erp', title: 'Simulate ERP cutover slip · 15 days', subtitle: 'Demo scenario', icon: Zap, href: `${ROUTES.simulator}?target=e-erp-core&days=15`, group: 'Quick actions' },
  { id: 'act-review', title: 'Review AI-inferred links', subtitle: 'Admin → Relationship review', icon: Zap, href: `${ROUTES.admin}?tab=relationships`, group: 'Quick actions' },
  { id: 'act-ask', title: 'Ask ImpactMesh…', subtitle: 'Rovo-style assistant', icon: ArrowRight, href: ROUTES.ask, group: 'Quick actions' },
]

export function CommandPalette() {
  const { paletteOpen, setPaletteOpen } = useAppState()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [index, setIndex] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen(!paletteOpen)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [paletteOpen, setPaletteOpen])

  useEffect(() => {
    if (paletteOpen) {
      setQ('')
      setIndex(0)
      setTimeout(() => input.current?.focus(), 10)
    }
  }, [paletteOpen])

  const items = useMemo<Item[]>(() => {
    const query = q.trim().toLowerCase()
    const actions = ACTIONS.filter((a) => !query || a.title.toLowerCase().includes(query))
    const results: Item[] = (query ? searchNow(query) : searchNow('').filter((r) => r.type === 'goal' || r.type === 'decision').slice(0, 6))
      .slice(0, 24)
      .map((r: SearchResult) => ({
        id: r.id,
        title: r.title,
        subtitle: r.subtitle,
        ref: r.ref,
        icon: TYPE_ICON[r.type],
        href: r.type === 'issue' ? `/boards?issue=${r.id}` : r.href,
        group: query ? TYPE_LABEL[r.type] : 'Suggested',
      }))
    return [...actions, ...results]
  }, [q])

  useEffect(() => setIndex(0), [q])

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-index="${index}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [index])

  if (!paletteOpen) return null

  const go = (item: Item) => {
    setPaletteOpen(false)
    navigate(item.href)
  }

  let lastGroup = ''
  return createPortal(
    <div className="fixed inset-0 z-[250] flex items-start justify-center px-4 pt-[12vh]">
      <div className="absolute inset-0 bg-scrim/25 backdrop-blur-[2px]" onClick={() => setPaletteOpen(false)} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="animate-modal-in relative w-full max-w-[600px] overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-[0_30px_80px_rgba(15,23,42,0.25)]"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-4">
          <Search size={15} className="text-slate-400" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setIndex((i) => Math.min(items.length - 1, i + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setIndex((i) => Math.max(0, i - 1))
              } else if (e.key === 'Enter' && items[index]) {
                e.preventDefault()
                go(items[index])
              } else if (e.key === 'Escape') {
                setPaletteOpen(false)
              }
            }}
            placeholder="Search goals, decisions, projects, Jira issues, teams…"
            className="h-12 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmdk-list"
            aria-activedescendant={items[index] ? `cmdk-${index}` : undefined}
          />
          <kbd className="rounded border border-slate-200 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">esc</kbd>
        </div>
        <div ref={list} id="cmdk-list" role="listbox" className="max-h-[52vh] overflow-y-auto p-2">
          {items.length === 0 && <p className="px-3 py-8 text-center text-xs text-slate-500">No matches for “{q}”.</p>}
          {items.map((item, i) => {
            const header = item.group !== lastGroup ? item.group : null
            lastGroup = item.group
            const Icon = item.icon
            return (
              <div key={`${item.group}-${item.id}`}>
                {header && (
                  <p className="px-2.5 pt-2 pb-1 font-mono text-[10px] tracking-[0.14em] text-slate-400 uppercase">{header}</p>
                )}
                <button
                  id={`cmdk-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={i === index}
                  type="button"
                  onMouseMove={() => setIndex(i)}
                  onClick={() => go(item)}
                  className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left ${i === index ? 'bg-emerald-50' : ''}`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      i === index ? 'bg-surface text-emerald-600' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <Icon size={14} strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      {item.ref && <span className="font-mono text-[11px] text-slate-400">{item.ref}</span>}
                      <span className="truncate text-[13px] font-medium text-slate-800">{item.title}</span>
                    </span>
                    <span className="block truncate text-[11px] text-slate-500">{item.subtitle}</span>
                  </span>
                  {i === index && <CornerDownLeft size={13} className="text-emerald-500" />}
                </button>
              </div>
            )
          })}
        </div>
        <div className="flex items-center gap-3 border-t border-slate-100 px-4 py-2 font-mono text-[10px] text-slate-400">
          <span>↑↓ navigate</span>
          <span>↵ open</span>
          <span>⌘K toggle</span>
        </div>
      </div>
    </div>,
    document.body,
  )
}
