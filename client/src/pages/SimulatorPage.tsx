import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Bookmark, FilePlus2, Play } from 'lucide-react'
import { PageFrame, PageHeader } from '../components/shell/PageFrame'
import {
  AffectedList,
  AiExplanation,
  DelayInput,
  ExposureCard,
  InterventionCards,
  SavedScenariosPanel,
  TargetPicker,
} from '../components/simulator/SimulatorParts'
import { Button, Card, EmptyState, ErrorState, Modal, Skeleton, SkeletonCard, useToast } from '../components/ui'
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
  { label: 'Sale prices late · 30 days', target: 'SALE-5', days: 30 },
  { label: 'Checkout test late · 1 week', target: 'SALE-6', days: 7 },
  { label: 'Sale stock late · 5 days', target: 'SALE-10', days: 5 },
  { label: 'Sale email late · 3 days', target: 'SALE-9', days: 3 },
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
  const runId = `${target}-${result?.delayDays}-${includeAi}`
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

  const panel = scenarios.length ? (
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
  ) : (
    false
  )

  return (
    <PageFrame panel={panel}>
      <div className="mx-auto max-w-[1280px] p-6">
        <PageHeader
          title="What if something is late?"
          description="Pick a task or decision and a delay. See what it holds up, what it costs and how to fix it."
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
                  Save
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

        <Card className="mb-5">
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
                <span className="mr-1 text-[12px] text-slate-400">Try:</span>
                {DEMOS.map((d) => (
                  <button
                    key={d.label}
                    type="button"
                    onClick={() => set({ target: d.target, days: String(d.days) })}
                    className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                      target === d.target && urlDays === d.days
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-surface text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-[12.5px] font-medium text-slate-600">
                Late by <span className="text-slate-900">{days} days</span>
              </p>
              <DelayInput value={days} onChange={setDays} />
            </div>
          </div>
        </Card>

        {/* Step 2 */}
        {!target ? (
          <EmptyState
            icon={<Play size={18} />}
            title="Choose what is late"
            body="Pick something above, or try one of the examples."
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

            <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
              <div className="space-y-4">
                <Card padded={false} className="overflow-hidden">
                  <div className="border-b border-slate-100 px-4 py-2.5 text-[13px]">
                    <span className="font-semibold text-slate-900">{label}</span>
                    <span className="text-slate-500"> late by {result.delayDays} days</span>
                  </div>
                  <div className="h-[460px] bg-canvas">
                    {flow && <FlowGraph nodes={flow.nodes} edges={flow.edges} fitKey={runId} ariaLabel={`Cascade from ${label}`} />}
                  </div>
                </Card>
                {explanation && <AiExplanation explanation={explanation} />}
              </div>
              <div className="space-y-4">
                <ExposureCard result={result} />
                <AffectedList result={result} />
              </div>
            </div>

            <h2 className="mt-6 mb-3 text-[15px] font-semibold tracking-tight text-slate-900">Ways to fix it</h2>
            {result.totals.total === 0 ? (
              <EmptyState title="Nothing to recover" body="This delay has no money impact, so there is nothing to compare." />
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
    </Modal>
  )
}
