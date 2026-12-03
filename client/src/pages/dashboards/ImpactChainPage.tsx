import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Layer, Rectangle, ResponsiveContainer, Sankey, Tooltip } from 'recharts'
import { Lock, Pencil } from 'lucide-react'
import { PageFrame, PageHeader } from '../../components/shell/PageFrame'
import {
  Avatar,
  Card,
  CardHeader,
  ErrorState,
  FormulaPopover,
  HEALTH_HEX,
  IllustrativeNote,
  Money,
  Pill,
  Segmented,
  SkeletonCard,
  useToast,
} from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import {
  PROFILE_FIELD_LABEL,
  exposureSummaryNow,
  getFinancialProfiles,
  getPerson,
  simulateNow,
  updateFinancialInput,
  type EditableProfileField,
} from '../../services'
import { useStoreVersion } from '../../services/store'
import { EPICS, GOALS, INITIATIVES } from '../../data/org'
import type { FinancialProfile, Health } from '../../data/types'
import { shortDate, usd, usdShort } from '../../lib/format'
import { useCan } from '../../forge/Platform'
import { useWrite } from '../../hooks/useWrite'

type SNode = { name: string; health: Health; kind: 'goal' | 'initiative' | 'epic' | 'tickets'; id: string; value?: number; amount?: number }

export function ImpactChainPage() {
  useStoreVersion()
  const [horizon, setHorizon] = useState<'15' | '30' | '60'>('30')
  const days = Number(horizon)
  const profiles = useAsync(getFinancialProfiles, [])
  const [initiativeId, setInitiativeId] = useState('i-erp')

  const chain = useMemo(() => {
    const nodes: SNode[] = []
    const index = new Map<string, number>()
    const add = (n: SNode) => {
      index.set(n.id, nodes.length)
      nodes.push(n)
    }
    const epicValue = new Map(EPICS.map((e) => [e.id, simulateNow(e.id, days).totals.total]))
    // Display-only floor so small value lines stay visible; labels and tooltips show true values.
    const floor = Math.max(...epicValue.values()) * 0.06
    const width = (v: number) => Math.max(floor, v, 1)
    GOALS.forEach((g) => add({ id: g.id, name: g.title, health: g.health, kind: 'goal', amount: 0 }))
    INITIATIVES.forEach((i) => add({ id: i.id, name: i.title, health: i.health, kind: 'initiative' }))
    EPICS.forEach((e) => add({ id: e.id, name: `${e.key} ${e.title}`, health: e.health, kind: 'epic', amount: epicValue.get(e.id) }))
    EPICS.forEach((e) => add({ id: `t-${e.id}`, name: `${e.openTickets} open tickets`, health: e.health, kind: 'tickets' }))
    const links: { source: number; target: number; value: number; health: Health; formula: string }[] = []
    for (const i of INITIATIVES) {
      const total = i.epicIds.reduce((s, id) => s + (epicValue.get(id) ?? 0), 0)
      const shown = i.epicIds.reduce((s, id) => s + width(epicValue.get(id) ?? 0), 0)
      const goals = GOALS.filter((g) => g.initiativeIds.includes(i.id))
      for (const g of goals) {
        nodes[index.get(g.id)!].amount! += total / goals.length
        links.push({
          source: index.get(g.id)!,
          target: index.get(i.id)!,
          value: shown / goals.length,
          health: i.health,
          formula: `${usd(total)} ÷ ${goals.length} goal${goals.length > 1 ? 's' : ''} = ${usd(total / goals.length)}`,
        })
      }
      for (const eid of i.epicIds) {
        const e = EPICS.find((x) => x.id === eid)!
        links.push({
          source: index.get(i.id)!,
          target: index.get(eid)!,
          value: width(epicValue.get(eid) ?? 0),
          health: e.health,
          formula: `${days}-day slip of ${e.title} = ${usd(epicValue.get(eid) ?? 0)}`,
        })
        links.push({
          source: index.get(eid)!,
          target: index.get(`t-${eid}`)!,
          value: width(epicValue.get(eid) ?? 0),
          health: e.health,
          formula: `${e.openTickets} open of ${e.totalTickets} tickets carry ${usd(epicValue.get(eid) ?? 0)}`,
        })
      }
    }
    return { nodes, links, epicValue }
  }, [days])

  const summary = exposureSummaryNow(days)
  const forInitiative = (profiles.data ?? []).filter((p) => p.initiativeId === initiativeId)

  return (
    <PageFrame subnav>
      <div className="mx-auto max-w-[1240px] p-6">
        <PageHeader
          label="ImpactChain"
          title="Strategy → initiatives → work → value"
          description="Trace each goal to the work that delivers it. Ribbon width is the slip exposure computed from explicit business inputs; colour is health."
          actions={
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-500">Slip horizon</span>
              <Segmented
                size="xs"
                label="Slip horizon"
                value={horizon}
                onChange={setHorizon}
                options={[
                  { value: '15', label: '15d' },
                  { value: '30', label: '30d' },
                  { value: '60', label: '60d' },
                ]}
              />
            </div>
          }
        />

        <div className="mb-5 grid gap-3 md:grid-cols-3">
          {(
            [
              ['Revenue timing exposure', summary.totals.revenue, 'revenue', 'Revenue that arrives later if each value line slips'],
              ['Cost exposure', summary.totals.cost, 'cost', 'Run-cost incurred while delivery is late'],
              ['Delayed benefits', summary.totals.benefit, 'benefit', 'Benefits postponed by the slip'],
            ] as const
          ).map(([label, value, cat, hint]) => (
            <Card key={label}>
              <p className="text-[11.5px] font-medium text-slate-500">{label}</p>
              <div className="mt-1.5">
                <Money value={value} calculations={summary.calcs.filter((c) => c.category === cat)} size="xl" />
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                {hint} · {days}-day slip of every value line
              </p>
            </Card>
          ))}
        </div>

        <Card className="mb-5">
          <CardHeader
            label="Value chain"
            title="Goal → Initiative → Epic → Tickets"
            actions={
              <>
                <FormulaPopover
                  variant="link"
                  calculations={EPICS.map((e) => {
                    const r = simulateNow(e.id, days)
                    return {
                      id: `chain-${e.id}`,
                      label: `${e.key} ${e.title}`,
                      category: 'cost' as const,
                      expression: `${days}-day slip exposure = ${usd(r.totals.total)}`,
                      result: r.totals.total,
                      inputs: r.calculations.filter((c) => c.category !== 'gross-profit').map((c) => ({ label: c.label, value: usd(c.result) })),
                    }
                  })}
                  note="Each epic's ribbon is its own cascade exposure; initiative and goal widths are sums, so overlapping paths are counted once per epic."
                />
                <IllustrativeNote />
              </>
            }
          />
          <div className="h-[520px]">
            <ResponsiveContainer width="100%" height="100%">
              <Sankey
                data={{ nodes: chain.nodes, links: chain.links }}
                nodeWidth={12}
                nodePadding={22}
                margin={{ top: 10, right: 190, bottom: 10, left: 10 }}
                link={<ChainLink />}
                node={<ChainNode onSelect={(id) => INITIATIVES.some((i) => i.id === id) && setInitiativeId(id)} />}
                iterations={64}
              >
                <Tooltip content={<ChainTooltip />} />
              </Sankey>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-slate-500">
            {(['attention', 'watch', 'healthy'] as const).map((h) => (
              <span key={h} className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: HEALTH_HEX[h].border }} />
                {h === 'attention' ? 'Needs attention' : h === 'watch' ? 'Watch' : 'Healthy'}
              </span>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader
            label="Business inputs"
            title="Financial inputs per initiative"
            actions={
              <Segmented
                size="xs"
                label="Initiative"
                value={initiativeId}
                onChange={setInitiativeId}
                options={INITIATIVES.map((i) => ({ value: i.id, label: i.title }))}
              />
            }
          />
          <p className="mb-3 inline-flex items-center gap-1.5 text-[11.5px] text-slate-500">
            <Lock size={12} /> Explicit business inputs owned by people. AI never edits these; every $ figure is computed from them.
          </p>
          {profiles.loading && !profiles.data ? (
            <SkeletonCard lines={4} />
          ) : profiles.error ? (
            <ErrorState error={profiles.error} onRetry={profiles.reload} />
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {forInitiative.map((p) => (
                <ProfileEditor key={p.id} profile={p} />
              ))}
            </div>
          )}
        </Card>
      </div>
    </PageFrame>
  )
}

const FIELDS: { field: EditableProfileField; kind: 'usd' | 'pct' | 'date'; models: FinancialProfile['model'][] }[] = [
  { field: 'expectedAnnualRevenue', kind: 'usd', models: ['revenue', 'benefit'] },
  { field: 'dailyCost', kind: 'usd', models: ['cost'] },
  { field: 'marginPct', kind: 'pct', models: ['revenue'] },
  { field: 'upliftPct', kind: 'pct', models: ['benefit'] },
  { field: 'targetSavings', kind: 'usd', models: ['cost'] },
  { field: 'benefitStartDate', kind: 'date', models: ['cost', 'revenue', 'benefit'] },
]

function ProfileEditor({ profile }: { profile: FinancialProfile }) {
  const toast = useToast()
  const run = useWrite()
  const canEdit = useCan('financials.edit')
  const owner = getPerson(profile.ownerId)
  const fields = FIELDS.filter((f) => f.models.includes(profile.model))
  return (
    <div className="rounded-xl border border-slate-200 p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[13px] font-semibold text-slate-900">{profile.name}</p>
          <p className="text-[11px] text-slate-500">
            Model: <span className="capitalize">{profile.model}</span> ·{' '}
            <Link to="/admin?tab=financials" className="text-emerald-600 hover:underline">
              audit trail ({profile.audit.length})
            </Link>
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
          <Avatar initials={owner?.initials} teamId={owner?.teamId} size={18} title={owner?.name} />
          {owner?.name} · updated {shortDate(profile.updatedAt)}
        </span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        {fields.map((f) => (
          <FieldInput
            key={f.field}
            label={PROFILE_FIELD_LABEL[f.field]}
            kind={f.kind}
            value={profile[f.field]}
            readOnly={!canEdit}
            onSave={(v) =>
              run(() => updateFinancialInput(profile.id, f.field, v), {
                onSuccess: () =>
                  toast({ tone: 'success', title: 'Input updated', body: `${PROFILE_FIELD_LABEL[f.field]} on ${profile.name}. All figures recalculated.` }),
              })
            }
          />
        ))}
      </div>
    </div>
  )
}

function FieldInput({
  label,
  kind,
  value,
  onSave,
  readOnly = false,
}: {
  label: string
  kind: 'usd' | 'pct' | 'date'
  value: number | string
  onSave: (v: number | string) => void
  /** Financial inputs are owned by people with the CFO role; everyone else sees them read-only. */
  readOnly?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const v = kind === 'date' ? draft : Number(draft.replace(/[^0-9.]/g, ''))
    if (kind !== 'date' && (Number.isNaN(v) || (v as number) < 0)) {
      setDraft(null)
      return
    }
    if (String(v) !== String(value)) onSave(v)
    setDraft(null)
  }
  const display = kind === 'usd' ? usd(Number(value)) : kind === 'pct' ? `${value}%` : String(value)
  return (
    <label className="block">
      <span className="flex items-center gap-1 text-[10.5px] text-slate-500">
        {label} {!readOnly && <Pencil size={9} className="text-slate-300" />}
      </span>
      <input
        readOnly={readOnly}
        title={readOnly ? 'Only the CFO role can edit financial inputs.' : undefined}
        type={kind === 'date' ? 'date' : 'text'}
        inputMode={kind === 'date' ? undefined : 'decimal'}
        value={draft ?? (kind === 'date' ? String(value) : display)}
        onFocus={() => !readOnly && setDraft(String(value))}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'Escape') {
            setDraft(null)
            ;(e.target as HTMLInputElement).blur()
          }
        }}
        className={`mt-0.5 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-[12.5px] text-slate-800 outline-none ${
          readOnly ? 'cursor-default bg-slate-50' : 'bg-white focus:border-emerald-300 focus:ring-2 focus:ring-emerald-100'
        }`}
      />
    </label>
  )
}

// ── Sankey renderers ───────────────────────────────────────────────────────

type NodeProps = { x?: number; y?: number; width?: number; height?: number; payload?: SNode & { value: number }; onSelect?: (id: string) => void }

function ChainNode({ x = 0, y = 0, width = 0, height = 0, payload, onSelect }: NodeProps) {
  if (!payload) return null
  const color = HEALTH_HEX[payload.health].border
  const isEpic = payload.kind === 'epic'
  return (
    <Layer>
      <Rectangle x={x} y={y} width={width} height={Math.max(2, height)} fill={color} fillOpacity={0.9} radius={3} />
      <text
        x={x + width + 8}
        y={y + height / 2}
        dy="0.35em"
        fontSize={11.5}
        fill="#0f172a"
        fontWeight={payload.kind === 'goal' ? 600 : 500}
        style={{ cursor: payload.kind === 'initiative' ? 'pointer' : 'default', fontFamily: 'Outfit' }}
        onClick={() => onSelect?.(payload.id)}
      >
        {payload.name}
      </text>
      {(isEpic || payload.kind === 'goal') && (
        <text x={x + width + 8} y={y + height / 2 + 14} dy="0.35em" fontSize={10} fill="#64748b" style={{ fontFamily: 'IBM Plex Mono' }}>
          {usdShort(payload.amount ?? payload.value)}
        </text>
      )}
    </Layer>
  )
}

type LinkProps = {
  sourceX?: number
  targetX?: number
  sourceY?: number
  targetY?: number
  sourceControlX?: number
  targetControlX?: number
  linkWidth?: number
  payload?: { health: Health }
}

function ChainLink({ sourceX = 0, targetX = 0, sourceY = 0, targetY = 0, sourceControlX = 0, targetControlX = 0, linkWidth = 0, payload }: LinkProps) {
  const color = HEALTH_HEX[payload?.health ?? 'info'].border
  return (
    <path
      d={`M${sourceX},${sourceY} C${sourceControlX},${sourceY} ${targetControlX},${targetY} ${targetX},${targetY}`}
      fill="none"
      stroke={color}
      strokeOpacity={0.22}
      strokeWidth={Math.max(1, linkWidth)}
    />
  )
}

function ChainTooltip({ active, payload }: { active?: boolean; payload?: { payload?: { payload?: { formula?: string; name?: string; value?: number } } }[] }) {
  const p = payload?.[0]?.payload?.payload
  if (!active || !p) return null
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11.5px] shadow-lg">
      {p.formula ? <p className="font-mono text-slate-700">{p.formula}</p> : <p className="text-slate-700">{p.name}</p>}
      <Pill tone="neutral" className="mt-1">
        Illustrative — demo assumptions
      </Pill>
    </div>
  )
}
