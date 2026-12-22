import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Check,
  FileText,
  FolderKanban,
  GitCompareArrows,
  Search,
  Ticket,
  Trash2,
  Workflow } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { EvaluatedIntervention, SimulationResult } from '../../lib/impact'
import type { Explanation } from '../../services/explain'
import { describeNode, type EntityRef, type SimulationTarget } from '../../services'
import { usd, usdShort } from '../../lib/format'
import { Button, Card, CardHeader, Money, Pill, SectionLabel } from '../ui'
import type { SavedScenario } from '../../state/AppState'

// ── Target picker ──────────────────────────────────────────────────────────

const KIND_ICON: Record<SimulationTarget['kind'], LucideIcon> = {
  decision: FileText,
  project: FolderKanban,
  dependency: Workflow,
  ticket: Ticket,
}

export function TargetPicker({
  targets,
  value,
  onChange,
}: {
  targets: SimulationTarget[]
  value: string
  onChange: (id: string) => void
}) {
  const kind = 'all' as SimulationTarget['kind'] | 'all'
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const wrap = useRef<HTMLDivElement>(null)
  const selected = targets.find((t) => t.id === value)

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase()
    return targets
      .filter((t) => kind === 'all' || t.kind === kind)
      .filter((t) => !query || `${t.label} ${t.ref ?? ''} ${t.sub}`.toLowerCase().includes(query))
      .slice(0, 40)
  }, [targets, kind, q])

  const pick = (t: SimulationTarget) => {
    onChange(t.id)
    setOpen(false)
    setQ('')
  }

  return (
    <div ref={wrap} className="relative" onBlur={(e) => !wrap.current?.contains(e.relatedTarget as Node) && setOpen(false)}>
      <label className="sr-only" htmlFor="target-search">
        Search for a decision, project, dependency or ticket
      </label>
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-surface px-3 focus-within:border-emerald-300 focus-within:ring-2 focus-within:ring-emerald-100">
        <Search size={14} className="text-slate-400" />
        <input
          id="target-search"
          role="combobox"
          aria-expanded={open}
          aria-controls="target-list"
          value={open ? q : selected ? `${selected.ref ? `${selected.ref} · ` : ''}${selected.label}` : q}
          placeholder="Search for a task, decision or project…"
          onFocus={() => {
            setOpen(true)
            setQ('')
          }}
          onChange={(e) => {
            setQ(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((i) => Math.min(filtered.length - 1, i + 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((i) => Math.max(0, i - 1))
            } else if (e.key === 'Enter' && filtered[active]) {
              e.preventDefault()
              pick(filtered[active])
            } else if (e.key === 'Escape') setOpen(false)
          }}
          className="h-9 flex-1 bg-transparent text-[13px] text-slate-800 outline-none placeholder:text-slate-400"
        />
        {selected && !open && (
          <Pill tone="neutral" className="capitalize">
            {selected.kind}
          </Pill>
        )}
      </div>
      {open && (
        <div
          id="target-list"
          role="listbox"
          className="absolute z-50 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border border-slate-200 bg-surface p-1 shadow-[0_14px_40px_rgba(15,23,42,0.14)]"
        >
          {filtered.length === 0 && <p className="px-3 py-4 text-center text-xs text-slate-500">No targets match.</p>}
          {filtered.map((t, i) => {
            const Icon = KIND_ICON[t.kind]
            return (
              <button
                key={t.id}
                type="button"
                role="option"
                aria-selected={t.id === value}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(t)}
                onMouseMove={() => setActive(i)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left ${i === active ? 'bg-emerald-50' : ''}`}
              >
                <Icon size={13} className="shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    {t.ref && <span className="font-mono text-[10.5px] text-slate-400">{t.ref}</span>}
                    <span className="truncate text-[12.5px] font-medium text-slate-800">{t.label}</span>
                  </span>
                  <span className="block truncate text-[11px] text-slate-500">{t.sub}</span>
                </span>
                {t.id === value && <Check size={13} className="text-emerald-600" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function DelayInput({ value, onChange }: { value: number; onChange: (d: number) => void }) {
  const presets = [7, 15, 30, 60]
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Delay presets">
        {presets.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={value === p}
            onClick={() => onChange(p)}
            className={`rounded-full border px-3 py-1.5 font-mono text-xs transition ${
              value === p ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-surface text-slate-600 hover:border-slate-300'
            }`}
          >
            {p}d
          </button>
        ))}
        <label className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-surface px-2.5 py-1 text-xs text-slate-500 focus-within:border-emerald-300">
          Custom
          <input
            type="number"
            min={1}
            max={365}
            value={value}
            onChange={(e) => onChange(Math.max(1, Math.min(365, Number(e.target.value) || 1)))}
            className="w-12 bg-transparent text-right font-mono text-slate-800 outline-none"
            aria-label="Custom delay in days"
          />
          days
        </label>
      </div>
      <input
        type="range"
        min={1}
        max={180}
        value={Math.min(value, 180)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="range-emerald mt-3 w-full"
        aria-label="Delay in days"
      />
    </div>
  )
}

// ── Exposure ───────────────────────────────────────────────────────────────

const PLAIN_LABEL: Partial<Record<string, string>> = {
  revenue: 'Sales that come in later',
  cost: 'Extra costs',
  benefit: 'Benefits that come later',
}

export function ExposureCard({ result }: { result: SimulationResult }) {
  const headline = result.calculations.filter((c) => c.category !== 'gross-profit')
  const gp = result.calculations.filter((c) => c.category === 'gross-profit')
  const note = headline.length > 1 ? `${headline.map((c) => usd(c.result)).join(' + ')} = ${usd(result.totals.total)}` : undefined
  return (
    <Card>
      <CardHeader title="What it costs" />
      <Money value={result.totals.total} calculations={result.calculations} note={note} size="xl" />
      {headline.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {headline.map((c) => (
            <li key={c.id} className="text-[12.5px]">
              <p className="text-slate-500">{PLAIN_LABEL[c.category] ?? c.label.replace(/ · .*$/, '')}</p>
              <p className="text-slate-800">{c.expression}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-[12.5px] text-slate-500">Nothing on this path has a money value, so the delay costs nothing directly.</p>
      )}
      {gp.length > 0 && (
        <p className="mt-3 text-[12.5px] text-slate-500">Of the delayed sales, {gp.map((c) => usd(c.result)).join(' + ')} is profit.</p>
      )}
    </Card>
  )
}

// ── Affected items ─────────────────────────────────────────────────────────

export function AffectedList({ result }: { result: SimulationResult }) {
  const items = result.affected
    .filter((a) => a.depth > 0)
    .map((a) => ({ a, ref: describeNode(a.id) }))
    .filter((x): x is { a: (typeof result.affected)[number]; ref: EntityRef } => Boolean(x.ref))
  return (
    <Card>
      <CardHeader title={`It also delays ${items.length} thing${items.length === 1 ? '' : 's'}`} />
      {items.length === 0 && <p className="text-[12.5px] text-slate-500">Nothing else is affected.</p>}
      <ul className="space-y-1.5">
        {items.map(({ a, ref }) => (
          <li key={a.id} className="flex items-center gap-2 text-[12.5px]">
            <Link to={ref.href} className="min-w-0 flex-1 truncate text-slate-700 hover:text-emerald-700">
              {ref.label}
            </Link>
            <span className={`shrink-0 text-[11.5px] ${a.delayDays < result.delayDays ? 'text-amber-600' : 'text-rose-500'}`}>+{a.delayDays} days</span>
          </li>
        ))}
      </ul>
      {result.absorbed.length > 0 && (
        <p className="mt-3 text-[12px] text-slate-500">
          Spare time absorbs it for: {result.absorbed.map((a) => describeNode(a.id)?.label ?? a.id).join(', ')}.
        </p>
      )}
    </Card>
  )
}

// ── Plain-words explanation ────────────────────────────────────────────────

export function AiExplanation({ explanation }: { explanation: Explanation; result?: SimulationResult }) {
  // Keep the story; leave the link-confidence bookkeeping to the relationship review.
  const paragraphs = explanation.paragraphs.filter((p) => !/AI-inferred|Relationship review/.test(p))
  return (
    <Card>
      <CardHeader title="In plain words" />
      <div className="space-y-2 text-[13px] leading-relaxed text-slate-700">
        {paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
    </Card>
  )
}

// ── Interventions ──────────────────────────────────────────────────────────

export function InterventionCards({
  interventions,
  onApprove,
  stacked,
}: {
  interventions: EvaluatedIntervention[]
  onApprove: (i: EvaluatedIntervention) => void
  /** One per row, for narrow places such as the chat. */
  stacked?: boolean
}) {
  return (
    <div className={`grid gap-3 ${stacked ? '' : 'lg:grid-cols-3'}`}>
      {interventions.map((i) => (
        <Card key={i.id} selected={i.recommended} className="flex flex-col">
          {i.recommended && <p className="mb-1 text-[11.5px] font-semibold text-emerald-700">Recommended</p>}
          <p className="text-[13.5px] font-semibold text-slate-900">{i.title}</p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500">{i.description}</p>
          <p className="mt-3 text-[12.5px] text-slate-700">
            Wins back {i.daysRecovered} of {i.daysRecovered + i.residualDays} days · saves{' '}
            <Money value={i.avoided.result} calculations={[i.avoided]} short size="sm" /> · costs{' '}
            <Money value={i.cost.result} calculations={[i.cost]} short size="sm" /> · {i.risk} risk
          </p>
          <div className="mt-auto flex justify-end pt-3">
            <Button variant={i.recommended ? 'primary' : 'secondary'} onClick={() => onApprove(i)}>
              Approve…
            </Button>
          </div>
        </Card>
      ))}
    </div>
  )
}

// ── Saved scenarios ────────────────────────────────────────────────────────

export function SavedScenariosPanel({
  scenarios,
  compare,
  onToggleCompare,
  onLoad,
  onDelete,
  onCompare,
  totals,
}: {
  scenarios: SavedScenario[]
  compare: string[]
  onToggleCompare: (id: string) => void
  onLoad: (s: SavedScenario) => void
  onDelete: (id: string) => void
  onCompare: () => void
  totals: Record<string, number>
}) {
  return (
    <div className="px-3 pt-4 pb-3">
      <div className="mb-2 flex items-center justify-between px-1">
        <SectionLabel>Saved scenarios</SectionLabel>
        <Button size="xs" variant={compare.length === 2 ? 'primary' : 'ghost'} disabled={compare.length !== 2} onClick={onCompare} icon={<GitCompareArrows size={11} />}>
          Compare
        </Button>
      </div>
      {scenarios.length === 0 && <p className="px-1 text-xs text-slate-500">Save a scenario to compare it later.</p>}
      <ul className="max-h-56 space-y-1 overflow-y-auto">
        {scenarios.map((s) => (
          <li key={s.id} className="group flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-surface">
            <input
              type="checkbox"
              checked={compare.includes(s.id)}
              onChange={() => onToggleCompare(s.id)}
              aria-label={`Select ${s.name} for comparison`}
              className="accent-emerald-600"
              disabled={!compare.includes(s.id) && compare.length >= 2}
            />
            <button type="button" onClick={() => onLoad(s)} className="min-w-0 flex-1 text-left">
              <span className="block truncate text-[12px] font-medium text-slate-700">{s.name}</span>
              <span className="block font-mono text-[10.5px] text-slate-400">
                {usdShort(totals[s.id] ?? 0)} · {s.savedAt}
              </span>
            </button>
            <button
              type="button"
              aria-label={`Delete ${s.name}`}
              onClick={() => onDelete(s.id)}
              className="rounded p-1 text-slate-300 opacity-0 group-hover:opacity-100 hover:text-rose-500 focus:opacity-100"
            >
              <Trash2 size={12} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
