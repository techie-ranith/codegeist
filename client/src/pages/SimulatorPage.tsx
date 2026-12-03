import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Bookmark, FilePlus2, Play, RotateCcw, Sparkles } from 'lucide-react'
import { PageFrame, PageHeader, RightPanel } from '../components/shell/PageFrame'
import {
  AffectedList,
  AiExplanation,
  DelayInput,
  ExposureCard,
  InterventionCards,
  SavedScenariosPanel,
  TargetPicker,
} from '../components/simulator/SimulatorParts'
import { Button, Card, CardHeader, EmptyState, ErrorState, IllustrativeNote, Modal, Pill, Skeleton, SkeletonCard, Toggle, useToast } from '../components/ui'
import { FlowGraph } from '../components/graph/FlowGraph'
import { simulationFlow } from '../components/shared/impactGraph'
import { JiraApproveModal } from '../components/shared/JiraApproveModal'
import { useAsync } from '../hooks/useAsync'
import { useDebounced } from '../hooks/useDebounced'
import {
  createReport,
  getSimulationTargets,
  interventionsNow,
  rulesNow,
  simulateImpact,
  simulateNow,
  type EvaluatedIntervention,
  type SimulationResult,
} from '../services'
import { explainSimulation, targetName } from '../services/explain'
import { useAppState, type SavedScenario } from '../state/AppState'
import { usd } from '../lib/format'
import { useWrite } from '../hooks/useWrite'

const DEMOS = [
  { label: 'ERP cutover · 15 days', target: 'e-erp-core', days: 15 },
  { label: 'E-commerce checkout · 30 days', target: 'e-bill', days: 30 },
  { label: 'Onboarding · 6 months', target: 'e-onb', days: 180 },
  { label: 'Auth rewrite · 2 weeks', target: 'e-auth', days: 14 },
]

export function SimulatorPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const run = useWrite()
  const { scenarios, saveScenario, deleteScenario } = useAppState()

  const target = params.get('target') ?? ''
  const urlDays = Number(params.get('days') ?? 15) || 15
  const includeAi = params.get('ai') ? params.get('ai') === '1' : rulesNow().includeAiInferredInSimulation
  const [days, setDays] = useState(urlDays)
  const debouncedDays = useDebounced(days, 220)

  useEffect(() => setDays(urlDays), [urlDays])
  useEffect(() => {
    if (debouncedDays !== urlDays && target) {
      const next = new URLSearchParams(params)
      next.set('days', String(debouncedDays))
      setParams(next, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedDays])

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }

  const targets = useAsync(getSimulationTargets, [])
  const sim = useAsync<SimulationResult | null>(
    () => (target ? simulateImpact(target, urlDays, includeAi) : Promise.resolve(null)),
    [target, urlDays, includeAi],
  )
  const result = sim.data ?? null
  const interventions = useMemo(
    () => (result && target ? interventionsNow(target, result.delayDays, includeAi) : []),
    [result, target, includeAi],
  )
  const explanation = useMemo(() => (result ? explainSimulation(result) : null), [result])
  const [replay, setReplay] = useState(0)
  const runId = `${target}-${result?.delayDays}-${includeAi}-${replay}`
  const flow = useMemo(() => (result ? simulationFlow(result, { runId }) : null), [result, runId])

  const [draft, setDraft] = useState<EvaluatedIntervention | null>(null)
  const [approved, setApproved] = useState<Record<string, string>>({})
  const [compare, setCompare] = useState<string[]>([])
  const [compareOpen, setCompareOpen] = useState(false)

  const scenarioTotals = useMemo(
    () => Object.fromEntries(scenarios.map((s) => [s.id, simulateNow(s.targetId, s.days, s.includeAi).totals.total])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scenarios, result],
  )

  const label = target ? targetName(target) : ''
  const step = !target ? 1 : !result ? 2 : 3

  const panel = (
    <RightPanel
      label="Context"
      top={
        <SavedScenariosPanel
          scenarios={scenarios}
          compare={compare}
          totals={scenarioTotals}
          onToggleCompare={(id) => setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id].slice(-2)))}
          onLoad={(s: SavedScenario) => set({ target: s.targetId, days: String(s.days), ai: s.includeAi ? '1' : '0' })}
          onDelete={(id) => {
            deleteScenario(id)
            setCompare((c) => c.filter((x) => x !== id))
          }}
          onCompare={() => setCompareOpen(true)}
        />
      }
    />
  )

  return (
    <PageFrame panel={panel}>
      <div className="mx-auto max-w-[1280px] p-6">
        <PageHeader
          label="Impact Simulator"
          title="If this slips, what breaks — and what does it cost?"
          description="Pick a decision, project, dependency or ticket, set a delay, and watch the cascade. Every number is computed deterministically from business inputs."
          actions={
            result && (
              <>
                <Button
                  icon={<Bookmark size={13} />}
                  onClick={() => {
                    const s = saveScenario({ name: `${label} · ${result.delayDays}d`, targetId: target, days: result.delayDays, includeAi })
                    toast({ tone: 'success', title: 'Scenario saved', body: s.name })
                  }}
                >
                  Save scenario
                </Button>
                <Button
                  icon={<FilePlus2 size={13} />}
                  onClick={() =>
                    run(() => createReport({ title: `${label} — ${result.delayDays}-day slip`, targetId: target, delayDays: result.delayDays }), {
                      failureTitle: 'Report not created',
                      onSuccess: (r) => {
                        toast({ tone: 'success', title: 'Report generated', body: r.title })
                        navigate(`/reports/${r.id}`)
                      },
                    })
                  }
                >
                  Create report
                </Button>
              </>
            )
          }
        />

        <Stepper step={step} />

        {/* Step 1 */}
        <Card className="mb-5">
          <CardHeader label="Step 1" title="Pick a target and a delay" />
          <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
            <div>
              {targets.loading && !targets.data ? (
                <Skeleton className="h-[72px]" />
              ) : targets.error ? (
                <ErrorState error={targets.error} onRetry={targets.reload} />
              ) : (
                <TargetPicker targets={targets.data ?? []} value={target} onChange={(id) => set({ target: id })} />
              )}
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] text-slate-400">Demo scenarios:</span>
                {DEMOS.map((d) => (
                  <button
                    key={d.label}
                    type="button"
                    onClick={() => set({ target: d.target, days: String(d.days) })}
                    className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                      target === d.target && urlDays === d.days
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-[11.5px] font-medium text-slate-600">
                Delay: <span className="font-mono text-slate-900">{days} days</span>
              </p>
              <DelayInput value={days} onChange={setDays} />
              <div className="mt-3">
                <Toggle
                  checked={includeAi}
                  onChange={(v) => set({ ai: v ? '1' : '0' })}
                  label="Include AI-inferred links"
                  description="Unconfirmed links are dashed in the graph and lower path confidence."
                />
              </div>
            </div>
          </div>
        </Card>

        {/* Step 2 */}
        {!target ? (
          <EmptyState
            icon={<Play size={18} />}
            title="Choose what slips"
            body="Pick a target above or start from a demo scenario to see the cascade, the $ exposure and intervention options."
          />
        ) : sim.error ? (
          <ErrorState error={sim.error} onRetry={sim.reload} title="Could not run the simulation" />
        ) : !result ? (
          <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
            <SkeletonCard lines={10} />
            <SkeletonCard lines={6} />
          </div>
        ) : (
          <>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-mono text-[11px] font-medium tracking-[0.14em] text-slate-500 uppercase">Step 2 · See the impact</h2>
              {sim.loading && <span className="text-[11px] text-slate-400">Recalculating…</span>}
            </div>
            <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
              <div className="space-y-4">
                <Card padded={false} className="overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                    <div className="flex items-center gap-2 text-[12.5px]">
                      <span className="font-semibold text-slate-900">{label}</span>
                      <Pill tone="critical">+{result.delayDays} days</Pill>
                    </div>
                    <div className="flex items-center gap-3 text-[10.5px] text-slate-500">
                      <Legend color="#F87171" label="Full slip" />
                      <Legend color="#F59E0B" label="Partly absorbed" />
                      <Legend color="#cbd5e1" label="Absorbed by slack" />
                      <Button size="xs" variant="ghost" icon={<RotateCcw size={11} />} onClick={() => setReplay((r) => r + 1)}>
                        Replay
                      </Button>
                    </div>
                  </div>
                  <div className="h-[460px] bg-[#F4F5F7]">
                    {flow && <FlowGraph nodes={flow.nodes} edges={flow.edges} fitKey={runId} ariaLabel={`Cascade from ${label}`} />}
                  </div>
                </Card>
                {explanation && <AiExplanation explanation={explanation} result={result} />}
              </div>
              <div className="space-y-4">
                <ExposureCard result={result} />
                <AffectedList result={result} />
              </div>
            </div>

            {/* Step 3 */}
            <div className="mt-6 mb-2 flex items-center justify-between">
              <h2 className="font-mono text-[11px] font-medium tracking-[0.14em] text-slate-500 uppercase">Step 3 · Compare interventions</h2>
              <IllustrativeNote />
            </div>
            {result.totals.total === 0 ? (
              <EmptyState icon={<Sparkles size={18} />} title="No exposure to recover" body="This slip has no financial impact, so there is nothing to compare." />
            ) : (
              <InterventionCards interventions={interventions} onApprove={(i) => setDraft(i)} />
            )}
            {Object.keys(approved).length > 0 && (
              <p className="mt-3 text-xs text-emerald-700">
                Created in Jira: {Object.entries(approved).map(([k, v]) => `${v} (${k})`).join(', ')}
              </p>
            )}
          </>
        )}
      </div>

      <JiraApproveModal
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        draft={draft?.jira ?? null}
        context={draft ? `${draft.title} — recovers ${draft.daysRecovered} days, avoids ${usd(draft.avoided.result)}` : undefined}
        onCreated={(key) => draft && setApproved((a) => ({ ...a, [draft.title]: key }))}
      />

      <CompareModal open={compareOpen} onClose={() => setCompareOpen(false)} scenarios={scenarios.filter((s) => compare.includes(s.id))} />
    </PageFrame>
  )
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="hidden items-center gap-1 lg:inline-flex">
      <span className="h-2 w-2 rotate-45 border" style={{ borderColor: color, background: `${color}22` }} />
      {label}
    </span>
  )
}

function Stepper({ step }: { step: number }) {
  const steps = ['Pick a target', 'See the impact', 'Compare interventions']
  return (
    <ol className="mb-4 flex items-center gap-2" aria-label="Progress">
      {steps.map((s, i) => {
        const n = i + 1
        const done = step > n || (n === 3 && step === 3)
        const current = step === n
        return (
          <li key={s} className="flex items-center gap-2" aria-current={current ? 'step' : undefined}>
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px] ${
                done || current ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-500'
              }`}
            >
              {n}
            </span>
            <span className={`text-xs ${done || current ? 'font-medium text-slate-800' : 'text-slate-400'}`}>{s}</span>
            {n < 3 && <span className="mx-1 h-px w-8 bg-slate-200" />}
          </li>
        )
      })}
    </ol>
  )
}

function CompareModal({ open, onClose, scenarios }: { open: boolean; onClose: () => void; scenarios: SavedScenario[] }) {
  const rows = scenarios.map((s) => {
    const r = simulateNow(s.targetId, s.days, s.includeAi)
    const best = interventionsNow(s.targetId, s.days, s.includeAi).find((i) => i.recommended)
    return { s, r, best }
  })
  return (
    <Modal open={open} onClose={onClose} title="Compare scenarios" width={820}>
      <div className="grid gap-4 md:grid-cols-2">
        {rows.map(({ s, r, best }) => (
          <div key={s.id} className="rounded-xl border border-slate-200 p-4">
            <p className="text-[13px] font-semibold text-slate-900">{s.name}</p>
            <p className="text-[11px] text-slate-500">
              {targetName(s.targetId)} · {s.days} days · {s.includeAi ? 'incl.' : 'excl.'} AI-inferred links
            </p>
            <p className="mt-3 font-mono text-2xl text-slate-900">{usd(r.totals.total)}</p>
            <dl className="mt-3 space-y-1 text-[12px]">
              {(
                [
                  ['Revenue timing', usd(r.totals.revenue)],
                  ['Cost exposure', usd(r.totals.cost)],
                  ['Delayed benefits', usd(r.totals.benefit)],
                  ['Gross-profit exposure', usd(r.totals.grossProfit)],
                  ['Downstream items', String(r.affected.length - 1)],
                  ['Path confidence', `${r.confidence.confirmedPct}% confirmed`],
                  ['Recommended action', best ? `${best.title} (avoids ${usd(best.avoided.result)})` : '—'],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-slate-50 py-1">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="text-right font-mono text-slate-800">{v}</dd>
                </div>
              ))}
            </dl>
            <details className="mt-3 text-[11px] text-slate-500">
              <summary className="cursor-pointer text-emerald-700">How is this calculated?</summary>
              <ul className="mt-2 space-y-1 font-mono">
                {r.calculations.map((c) => (
                  <li key={c.id}>{c.expression}</li>
                ))}
              </ul>
            </details>
          </div>
        ))}
      </div>
      {rows.length === 2 && (
        <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 font-mono text-[12px] text-slate-700">
          Difference: {usd(Math.abs(rows[0].r.totals.total - rows[1].r.totals.total))} (
          {rows[0].r.totals.total >= rows[1].r.totals.total ? rows[0].s.name : rows[1].s.name} is larger)
        </p>
      )}
      <IllustrativeNote className="mt-3" />
    </Modal>
  )
}
