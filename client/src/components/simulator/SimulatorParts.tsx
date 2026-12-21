import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bot,
  Check,
  FileText,
  Flag,
  FolderKanban,
  GitCompareArrows,
  Layers,
  Milestone,
  Search,
  Sparkles,
  Star,
  Ticket,
  Trash2,
  Users,
  Workflow,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { EvaluatedIntervention, SimulationResult } from '../../lib/impact'
import type { Explanation } from '../../services/explain'
import { describeNode, getTeam, type EntityRef, type SimulationTarget } from '../../services'
import { usd, usdShort } from '../../lib/format'
import { AiTag, Button, Card, CardHeader, ConfidenceBar, FormulaPopover, IllustrativeNote, Money, Pill, SectionLabel, Segmented } from '../ui'
import type { SavedScenario } from '../../state/AppState'
import type { TeamId } from '../../data/types'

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
  const [kind, setKind] = useState<SimulationTarget['kind'] | 'all'>('all')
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
      <div className="mb-2">
        <Segmented
          size="xs"
          label="Target type"
          value={kind}
          onChange={(k) => {
            setKind(k)
            setOpen(true)
          }}
          options={[
            { value: 'all', label: 'All' },
            { value: 'decision', label: 'Decision' },
            { value: 'project', label: 'Project' },
            { value: 'dependency', label: 'Dependency' },
            { value: 'ticket', label: 'Ticket' },
          ]}
        />
      </div>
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
          placeholder="Search decisions, projects, dependencies, tickets…"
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

export function ExposureCard({ result }: { result: SimulationResult }) {
  const headline = result.calculations.filter((c) => c.category !== 'gross-profit')
  const gp = result.calculations.filter((c) => c.category === 'gross-profit')
  const note = headline.length > 1 ? `${headline.map((c) => usd(c.result)).join(' + ')} = ${usd(result.totals.total)}` : undefined
  return (
    <Card>
      <CardHeader label="Financial exposure" actions={<FormulaPopover calculations={result.calculations} note={note} variant="link" />} />
      <div className="flex items-baseline gap-2">
        <span className="font-mono text-[34px] leading-none font-medium tracking-tight text-slate-900 tabular-nums">
          {usd(result.totals.total)}
        </span>
        <span className="text-xs text-slate-500">over a {result.delayDays}-day slip</span>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2">
        {(
          [
            ['Revenue timing', result.totals.revenue, 'revenue'],
            ['Cost', result.totals.cost, 'cost'],
            ['Delayed benefits', result.totals.benefit, 'benefit'],
          ] as const
        ).map(([label, v, cat]) => (
          <div key={label} className="rounded-lg bg-slate-50 px-2.5 py-2">
            <dt className="text-[10.5px] text-slate-500">{label}</dt>
            <dd className="mt-0.5">
              <Money value={v} short size="sm" calculations={result.calculations.filter((c) => c.category === cat)} />
            </dd>
          </div>
        ))}
      </dl>
      {headline.length > 0 && (
        <ul className="mt-4 space-y-1.5">
          {headline.map((c) => (
            <li key={c.id} className="rounded-lg border border-slate-100 px-2.5 py-2">
              <p className="text-[11px] text-slate-500">{c.label}</p>
              <p className="mt-0.5 font-mono text-[11.5px] text-slate-800">{c.expression}</p>
            </li>
          ))}
        </ul>
      )}
      {gp.length > 0 && (
        <p className="mt-2 font-mono text-[11px] text-slate-500">
          of which gross-profit exposure: {gp.map((c) => usd(c.result)).join(' + ')}
        </p>
      )}
      {headline.length === 0 && (
        <p className="mt-3 text-xs text-slate-500">Nothing on this path carries a financial input, so there is no $ exposure.</p>
      )}
      <IllustrativeNote className="mt-3" />
    </Card>
  )
}

// ── Affected items ─────────────────────────────────────────────────────────

const GROUPS: { key: string; label: string; icon: LucideIcon; match: (r: EntityRef) => boolean }[] = [
  { key: 'goal', label: 'Goals', icon: Flag, match: (r) => r.type === 'goal' },
  { key: 'initiative', label: 'Initiatives', icon: Layers, match: (r) => r.type === 'initiative' },
  { key: 'milestone', label: 'Milestones', icon: Milestone, match: (r) => r.type === 'milestone' },
  { key: 'epic', label: 'Epics', icon: FolderKanban, match: (r) => r.type === 'epic' },
  { key: 'issue', label: 'Tickets', icon: Ticket, match: (r) => r.type === 'issue' },
]

export function AffectedList({ result }: { result: SimulationResult }) {
  const items = result.affected
    .filter((a) => a.depth > 0)
    .map((a) => ({ a, ref: describeNode(a.id) }))
    .filter((x): x is { a: (typeof result.affected)[number]; ref: EntityRef } => Boolean(x.ref))
  const teams = new Map<TeamId, number>()
  for (const { ref } of items) if (ref.teamId) teams.set(ref.teamId, (teams.get(ref.teamId) ?? 0) + 1)
  const target = describeNode(result.targetId)
  if (target?.teamId && !teams.has(target.teamId)) teams.set(target.teamId, 0)

  return (
    <Card>
      <CardHeader label="Affected items" title={`${items.length} downstream · ${teams.size} teams`} />
      {items.length === 0 && <p className="text-xs text-slate-500">No downstream items are affected.</p>}
      <div className="space-y-3">
        {GROUPS.map((g) => {
          const list = items.filter((x) => g.match(x.ref))
          if (!list.length) return null
          return (
            <div key={g.key}>
              <p className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <g.icon size={12} /> {g.label} <span className="font-mono text-slate-400">{list.length}</span>
              </p>
              <ul className="space-y-1">
                {list.map(({ a, ref }) => (
                  <li key={a.id} className="flex items-center gap-2 text-[12.5px]">
                    <span className="w-9 shrink-0 font-mono text-[10px] text-slate-400" title={`Depth ${a.depth}`}>
                      d{a.depth}
                    </span>
                    <Link to={ref.href} className="min-w-0 flex-1 truncate text-slate-700 hover:text-emerald-700">
                      {ref.ref && <span className="mr-1 font-mono text-[11px] text-slate-400">{ref.ref}</span>}
                      {ref.label}
                    </Link>
                    <span
                      className={`shrink-0 font-mono text-[11px] ${a.delayDays < result.delayDays ? 'text-amber-600' : 'text-rose-500'}`}
                    >
                      +{a.delayDays}d
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
        {teams.size > 0 && (
          <div>
            <p className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <Users size={12} /> Teams
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[...teams.keys()].map((t) => {
                const team = getTeam(t)
                return (
                  <Link key={t} to={`/boards?team=${t}`}>
                    <Pill tone={team.capacityPct > 100 ? 'critical' : 'neutral'}>
                      {team.name} · {team.capacityPct}%
                    </Pill>
                  </Link>
                )
              })}
            </div>
          </div>
        )}
        {result.absorbed.length > 0 && (
          <p className="rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] text-slate-500">
            Absorbed by slack:{' '}
            {result.absorbed.map((a) => `${describeNode(a.id)?.label ?? a.id} (${a.slackDays}d buffer)`).join(', ')}
          </p>
        )}
      </div>
    </Card>
  )
}

// ── AI explanation ─────────────────────────────────────────────────────────

export function AiExplanation({ explanation, result }: { explanation: Explanation; result: SimulationResult }) {
  return (
    <Card className="border-emerald-100 bg-gradient-to-b from-emerald-50/40 to-surface">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500 text-white">
            <Bot size={15} />
          </span>
          <div>
            <p className="text-[13px] font-semibold text-slate-900">ImpactMesh AI · explanation</p>
            <p className="text-[11px] text-slate-500">Numbers and wording from the ImpactMesh engine · no AI guesses</p>
          </div>
        </div>
        <AiTag label="Rovo" />
      </div>
      <div className="mt-3 space-y-2 text-[13px] leading-relaxed text-slate-700">
        {explanation.paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      <ConfidenceBarBlock result={result} />
      {explanation.citations.length > 0 && (
        <div className="mt-3">
          <SectionLabel>Links that drove this result</SectionLabel>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {explanation.citations.map((c) => (
              <span
                key={c.edgeId}
                className={`inline-flex items-center gap-1 rounded-full border bg-surface px-2 py-0.5 text-[10.5px] ${
                  c.inferred ? 'border-dashed border-emerald-300 text-emerald-700' : 'border-slate-200 text-slate-600'
                }`}
              >
                {c.inferred && <Sparkles size={9} />}
                <span className="font-mono">{c.from}</span> → {c.to}
                <span className="text-slate-400">· {c.inferred ? 'AI-inferred' : c.source}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  )
}

function ConfidenceBarBlock({ result }: { result: SimulationResult }) {
  return (
    <div className="mt-4 rounded-lg border border-slate-100 bg-surface p-3">
      <ConfidenceBar confirmed={result.confidence.confirmed} inferred={result.confidence.inferred} />
    </div>
  )
}

// ── Interventions ──────────────────────────────────────────────────────────

const RISK_TONE = { low: 'healthy', medium: 'watch', high: 'critical' } as const

export function InterventionCards({
  interventions,
  onApprove,
}: {
  interventions: EvaluatedIntervention[]
  onApprove: (i: EvaluatedIntervention) => void
}) {
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      {interventions.map((i) => (
        <Card key={i.id} selected={i.recommended} className="relative flex flex-col">
          {i.recommended && (
            <span className="absolute -top-2.5 left-4 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm">
              <Star size={10} fill="currentColor" /> Recommended
            </span>
          )}
          <p className="text-[13.5px] font-semibold text-slate-900">{i.title}</p>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-500">{i.description}</p>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-lg bg-slate-50 px-2.5 py-2">
              <dt className="text-slate-500">Days recovered</dt>
              <dd className="mt-0.5 font-mono text-base text-slate-900">
                {i.daysRecovered}
                <span className="text-xs text-slate-400"> / {i.daysRecovered + i.residualDays}</span>
              </dd>
            </div>
            <div className="rounded-lg bg-emerald-50/60 px-2.5 py-2">
              <dt className="text-slate-500">$ avoided</dt>
              <dd className="mt-0.5">
                <Money value={i.avoided.result} calculations={[i.avoided]} short size="md" />
              </dd>
            </div>
            <div className="rounded-lg bg-slate-50 px-2.5 py-2">
              <dt className="text-slate-500">Cost</dt>
              <dd className="mt-0.5">
                <Money value={i.cost.result} calculations={[i.cost]} short size="sm" />
              </dd>
            </div>
            <div className="rounded-lg bg-slate-50 px-2.5 py-2">
              <dt className="text-slate-500">Risk</dt>
              <dd className="mt-1">
                <Pill tone={RISK_TONE[i.risk]} className="capitalize">
                  {i.risk} risk
                </Pill>
              </dd>
            </div>
          </dl>
          <p className="mt-2 text-[11px] text-slate-500">{i.riskNote}</p>
          <div className="mt-auto flex items-center justify-between gap-2 pt-3">
            <span className="font-mono text-[11px] text-slate-500">net {usdShort(i.net)}</span>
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
