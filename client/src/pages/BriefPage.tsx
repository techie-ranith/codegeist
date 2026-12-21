import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Bot, CheckCircle2, ChevronRight, FileText, ShieldCheck } from 'lucide-react'
import { PageFrame } from '../components/shell/PageFrame'
import { Button, Card, ErrorState, Money, PageSkeleton, useToast } from '../components/ui'
import { JiraApproveModal } from '../components/shared/JiraApproveModal'
import { useAsync } from '../hooks/useAsync'
import { usePlatform } from '../forge/Platform'
import { createReport, getBrief, publishReport, TODAY, type BriefGoal, type BriefView } from '../services'
import { useAppState } from '../state/AppState'
import { shortDate, usd, usdShort } from '../lib/format'
import { ROUTES } from '../routes'
import type { Health } from '../data/types'

export const BRIEF_ROVO_PROMPT = 'Give me this week’s executive brief'

/**
 * The executive answer in one screen: how much is at risk, the single biggest
 * cause, and the one action worth approving. Everything else is one click away.
 */
export function BriefPage() {
  const { personaConfig } = useAppState()
  const { data, loading, error, reload } = useAsync(() => getBrief(personaConfig.personId), [personaConfig.personId])

  if (loading && !data) {
    return (
      <PageFrame panel={false}>
        <div className="mx-auto max-w-[880px] p-6">
          <PageSkeleton cards={3} label="Loading your brief" />
        </div>
      </PageFrame>
    )
  }
  if (error || !data) {
    return (
      <PageFrame panel={false}>
        <div className="p-6">
          <ErrorState error={error} onRetry={reload} />
        </div>
      </PageFrame>
    )
  }

  return (
    <PageFrame panel={false}>
      <div className="mx-auto max-w-[880px] space-y-6 px-6 py-8">
        <Headline brief={data} />
        <BigNumbers brief={data} />
        <Recommendation brief={data} />
        {data.awaitingYou.length > 0 && <AwaitingYou brief={data} />}
        <Goals goals={data.goals} />
        <Footer brief={data} />
      </div>
    </PageFrame>
  )
}

function Headline({ brief }: { brief: BriefView }) {
  const { personaConfig } = useAppState()
  const risk = brief.topRisk
  return (
    <header>
      <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-slate-500 uppercase">
        Executive brief · {shortDate(TODAY)} · for the {personaConfig.label}
      </p>
      <h1 className="mt-3 text-[32px] leading-tight font-semibold tracking-tight text-slate-900">
        <span className="text-rose-600">{usdShort(brief.valueAtRisk.total)}</span> of planned value is at risk.
      </h1>
      {risk && (
        <p className="mt-3 text-[17px] leading-relaxed text-slate-600">
          The biggest single cause is{' '}
          <Link
            to={risk.href}
            className="font-semibold text-slate-900 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-500"
          >
            {risk.label}
          </Link>
          {risk.ref ? <span className="text-slate-400"> ({risk.ref})</span> : null}. {risk.reason}
        </p>
      )}
    </header>
  )
}

function BigNumbers({ brief }: { brief: BriefView }) {
  const slipping = brief.goals.filter((g) => g.health === 'watch').length
  const atRisk = brief.goals.filter((g) => g.health === 'attention').length
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Card className="flex flex-col">
        <p className="text-[13px] font-medium text-slate-500">Value at risk</p>
        <Money
          value={brief.valueAtRisk.total}
          calculations={brief.valueAtRisk.calculations}
          note={brief.valueAtRisk.note}
          short
          size="xl"
          className="mt-2"
          title="How is this calculated?"
        />
        <p className="mt-auto pt-2 text-[12px] text-slate-500">Stalled decisions plus critical-path slip</p>
      </Card>
      <Card className="flex flex-col">
        <p className="text-[13px] font-medium text-slate-500">Strategic goals on track</p>
        <p className="mt-2 font-mono text-3xl font-medium tracking-tight text-slate-900">
          {brief.goalsOnTrack} <span className="text-lg text-slate-400">of {brief.goals.length}</span>
        </p>
        <p className="mt-auto pt-2 text-[12px] text-slate-500">
          {[slipping && `${slipping} slipping`, atRisk && `${atRisk} at risk`].filter(Boolean).join(' · ') || 'All on track'}
        </p>
      </Card>
      <Card className="flex flex-col">
        <p className="text-[13px] font-medium text-slate-500">Decisions stalled {brief.stalled.threshold}+ days</p>
        <p className="mt-2 font-mono text-3xl font-medium tracking-tight text-slate-900">{brief.stalled.count}</p>
        <p className="mt-auto pt-2 text-[12px] text-slate-500">Holding back {usdShort(brief.stalled.total)} of value</p>
      </Card>
    </div>
  )
}

function Recommendation({ brief }: { brief: BriefView }) {
  const [open, setOpen] = useState(false)
  const [created, setCreated] = useState<string | null>(null)
  const r = brief.recommendation
  if (!r) return null
  return (
    <Card selected className="border-l-4 border-l-emerald-500">
      <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-emerald-700 uppercase">What we recommend</p>
      <h2 className="mt-2 text-xl font-semibold text-slate-900">{r.title}</h2>
      <p className="mt-1 text-[15px] leading-relaxed text-slate-600">{r.description}</p>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Fact label="Time recovered" value={`${r.daysRecovered} of ${r.slipDays} days`} />
        <div>
          <dt className="text-[12px] text-slate-500">Loss avoided</dt>
          <dd className="mt-0.5">
            <Money value={r.avoided.result} calculations={[r.avoided]} short size="lg" title="Loss avoided — how is this calculated?" />
          </dd>
        </div>
        <Fact label="Cost" value={r.cost.result === 0 ? '$0' : usd(r.cost.result)} />
        <Fact label="Risk" value={r.risk[0].toUpperCase() + r.risk.slice(1)} note={r.riskNote} />
      </dl>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {created ? (
          <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-emerald-700">
            <CheckCircle2 size={15} /> Approved — {created} created in Jira
          </span>
        ) : (
          <Button variant="primary" size="md" icon={<ShieldCheck size={15} />} onClick={() => setOpen(true)}>
            Approve
          </Button>
        )}
        <Button size="md" to={`${ROUTES.simulator}?target=${r.targetId}&days=${r.slipDays}`} icon={<ArrowRight size={14} />}>
          Show me why
        </Button>
        <span className="text-[12px] text-slate-500">Approving creates a Jira task. Nothing is created until you confirm.</span>
      </div>

      <JiraApproveModal
        open={open}
        onClose={() => setOpen(false)}
        draft={r.jira}
        context={`${r.title} — recovers ${r.daysRecovered} days, avoids ${usd(r.avoided.result)}`}
        onCreated={setCreated}
      />
    </Card>
  )
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-[12px] text-slate-500">{label}</dt>
      <dd className="mt-0.5 font-mono text-xl font-medium text-slate-900" title={note}>
        {value}
      </dd>
      {note && <dd className="mt-0.5 text-[11.5px] leading-snug text-slate-500">{note}</dd>}
    </div>
  )
}

function AwaitingYou({ brief }: { brief: BriefView }) {
  return (
    <section aria-labelledby="awaiting-h">
      <h2 id="awaiting-h" className="mb-2 text-[15px] font-semibold text-slate-900">
        Waiting on you
      </h2>
      <Card padded={false}>
        <ul className="divide-y divide-slate-100">
          {brief.awaitingYou.map((d) => (
            <li key={d.id}>
              <Link to={`/dashboards/decisions/${d.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                <span className="font-mono text-[12px] text-slate-400">{d.key}</span>
                <span className="min-w-0 flex-1 truncate text-[14px] text-slate-800">{d.title}</span>
                <span className="text-[12px] text-slate-500">owner {d.ownerName}</span>
                <span className="font-mono text-[13px] text-slate-900">{usdShort(d.deferred)} deferred</span>
                <ChevronRight size={14} className="text-slate-300" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}

const LIGHT: Record<Health, string> = { healthy: 'bg-emerald-500', watch: 'bg-amber-400', attention: 'bg-rose-500', info: 'bg-sky-400' }

function Goals({ goals }: { goals: BriefGoal[] }) {
  return (
    <section aria-labelledby="goals-h">
      <h2 id="goals-h" className="mb-2 text-[15px] font-semibold text-slate-900">
        Strategic goals
      </h2>
      <Card padded={false}>
        <ul className="divide-y divide-slate-100">
          {goals.map((g) => (
            <li key={g.id}>
              <Link to={`${ROUTES.explore}?id=${g.id}`} className="flex items-center gap-4 px-4 py-3.5 hover:bg-slate-50">
                <span className={`h-3 w-3 shrink-0 rounded-full ${LIGHT[g.health]}`} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-medium text-slate-900">{g.title}</span>
                  <span className="block text-[12.5px] text-slate-500">
                    {g.status} · {g.progressPct}% done · {g.ownerName} · {g.quarter}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block text-[11px] text-slate-400">If work slips {g.exposure.days} days</span>
                  <Money value={g.exposure.total} calculations={g.exposure.calcs} short size="sm" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}

function Footer({ brief }: { brief: BriefView }) {
  const platform = usePlatform()
  const toast = useToast()
  const [publishing, setPublishing] = useState(false)
  const canPublish = platform.can('reports.publish') && Boolean(brief.topRisk)

  const publish = async () => {
    if (!brief.topRisk) return
    setPublishing(true)
    try {
      const report = await createReport({
        title: `Executive brief — ${shortDate(TODAY)}`,
        targetId: brief.topRisk.targetId,
        delayDays: brief.recommendation?.slipDays ?? 30,
        kind: 'brief',
      })
      const { url } = await publishReport(report.id)
      toast({ tone: 'success', title: 'Brief published to Confluence', body: url })
      if (platform.forge) platform.openExternal(url)
    } catch (e) {
      toast({ tone: 'error', title: 'Could not publish the brief', body: e instanceof Error ? e.message : String(e) })
    } finally {
      setPublishing(false)
    }
  }

  const askRovo = () =>
    platform
      .openInRovo(BRIEF_ROVO_PROMPT)
      .catch((e: unknown) => toast({ tone: 'error', title: 'Could not open Rovo', body: e instanceof Error ? e.message : String(e) }))

  return (
    <footer className="flex flex-col gap-4 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap gap-2">
        {platform.rovo && (
          <Button icon={<Bot size={14} />} onClick={() => void askRovo()}>
            Brief me in Rovo
          </Button>
        )}
        {canPublish && (
          <Button icon={<FileText size={14} />} onClick={() => void publish()} disabled={publishing}>
            {publishing ? 'Publishing…' : 'Publish to Confluence'}
          </Button>
        )}
      </div>
      <nav aria-label="Full analysis" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
        <span className="text-slate-500">See the full analysis:</span>
        <Link to={ROUTES.missionControl} className="font-medium text-emerald-700 hover:underline">
          Dependencies
        </Link>
        <Link to={ROUTES.decisions} className="font-medium text-emerald-700 hover:underline">
          Decisions
        </Link>
        <Link to={ROUTES.impactChain} className="font-medium text-emerald-700 hover:underline">
          Value chain
        </Link>
      </nav>
    </footer>
  )
}
