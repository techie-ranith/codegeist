import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  FileText,
  Gavel,
  Map as MapIcon,
  ShieldCheck,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { ExampleFlowStrip, PageFrame } from '../components/shell/PageFrame'
import {
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  InsightCard,
  List,
  ListRow,
  Money,
  PageSkeleton,
  Pill,
  ProgressBar,
  Sparkline,
  StatusBadge,
  useToast,
} from '../components/ui'
import { ActivityFeed } from '../components/shared/ActivityFeed'
import { IssueRow } from '../components/shared/IssueRow'
import { JiraApproveModal } from '../components/shared/JiraApproveModal'
import { OrgMapWorkspace } from '../components/IntelligenceMap/OrgMapWorkspace'
import { useAsync } from '../hooks/useAsync'
import { usePlatform } from '../forge/Platform'
import {
  TODAY,
  createReport,
  getBrief,
  getHome,
  getPerson,
  getTeam,
  publishReport,
  type BriefView,
  type GoalView,
  type IssueView,
  type KpiView,
} from '../services'
import { useAppState } from '../state/AppState'
import type { HomeSection } from '../state/personas'
import type { Insight } from '../data/types'
import { pct, plural, shortDate, usd, usdShort } from '../lib/format'
import { ROUTES } from '../routes'

export const BRIEF_ROVO_PROMPT = 'Give me this week’s executive brief'

const SECTIONS: HomeSection[] = ['attention', 'goals', 'team', 'activity', 'map']

const KPI_ICON: Record<string, LucideIcon> = {
  'on-track': Target,
  'decisions-stalled': Gavel,
  'critical-blocked': AlertTriangle,
  'over-capacity': Users,
}

function greeting(): string {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

/**
 * Overview: the executive brief and the day's overview on one page, with the
 * impact map below. What's at risk and the one action worth approving come first;
 * the persona's own order decides what follows.
 */
export function OverviewPage() {
  const { personaConfig } = useAppState()
  const brief = useAsync(() => getBrief(personaConfig.personId), [personaConfig.personId])
  const home = useAsync(getHome, [])

  if ((brief.loading && !brief.data) || (home.loading && !home.data)) {
    return (
      <PageFrame panel={false}>
        <div className="mx-auto max-w-[1320px] px-6 pt-4">
          <PageSkeleton cards={5} label="Loading your overview" />
        </div>
      </PageFrame>
    )
  }
  if (brief.error || home.error || !brief.data || !home.data) {
    return (
      <PageFrame panel={false}>
        <div className="p-6">
          <ErrorState
            error={brief.error ?? home.error}
            onRetry={() => {
              brief.reload()
              home.reload()
            }}
          />
        </div>
      </PageFrame>
    )
  }

  const b = brief.data
  const h = home.data
  const person = getPerson(personaConfig.personId)
  const risks = h.insights.filter((i) => i.severity !== 'minor').length
  const valueAtRisk = h.kpis.find((k) => k.id === 'value-at-risk')
  const tiles = h.kpis
    .filter((k) => k.id in KPI_ICON)
    .sort((x, y) => personaConfig.kpiOrder.indexOf(x.id) - personaConfig.kpiOrder.indexOf(y.id))
    .slice(0, 4)
  // When nothing waits on this person, recent activity takes that slot instead.
  const waiting = b.awaitingYou.length > 0
  const order = [...personaConfig.homeOrder, ...SECTIONS.filter((s) => !personaConfig.homeOrder.includes(s))].filter(
    (s) => waiting || s !== 'activity',
  )

  const sections: Record<HomeSection, ReactNode> = {
    attention: <Attention key="attention" insights={h.insights} sort={personaConfig.insightSort} />,
    goals: <Goals key="goals" goals={h.goals} />,
    team: <TeamFocus key="team" issues={h.issues} />,
    activity: (
      <Card key="activity">
        <CardHeader title="Recent activity" />
        <ActivityFeed items={h.activity} limit={5} />
      </Card>
    ),
    map: <MapSection key="map" />,
  }

  return (
    <PageFrame panel={false}>
      <div className="mx-auto max-w-[1320px] space-y-5 px-6 pt-4 pb-12">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[28px] font-semibold tracking-tight text-slate-900">
              {greeting()}, {person?.name.split(' ')[0] ?? 'there'}
            </h1>
            <p className="mt-1 text-[13.5px] text-slate-500">
              Brief for the {personaConfig.label} · {shortDate(TODAY)} · {plural(risks, 'thing')} need{risks === 1 ? 's' : ''} attention
            </p>
          </div>
          <BriefActions brief={b} />
        </header>

        <div className="grid gap-4 lg:grid-cols-12">
          <RiskHero brief={b} trend={valueAtRisk?.trend} className="lg:col-span-5" />
          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
            {tiles.map((k) => (
              <KpiTile key={k.id} kpi={k} footnote={k.id === 'decisions-stalled' ? `Holding back ${usdShort(b.stalled.total)}` : undefined} />
            ))}
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-12">
          <Recommendation brief={b} className="lg:col-span-7" />
          <div className="lg:col-span-5">
            {waiting ? (
              <AwaitingYou brief={b} />
            ) : (
              <Card className="h-full">
                <CardHeader title="Recent activity" />
                <ActivityFeed items={h.activity} limit={3} />
              </Card>
            )}
          </div>
        </div>

        {order.map((s) => sections[s])}
      </div>
    </PageFrame>
  )
}

// ── Top: what's at risk ─────────────────────────────────────────────────────

function RiskHero({ brief, trend, className = '' }: { brief: BriefView; trend?: number[]; className?: string }) {
  const risk = brief.topRisk
  return (
    <section
      aria-label="Value at risk"
      className={`relative flex flex-col overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500 via-emerald-600 to-emerald-700 p-5 text-white shadow-[0_18px_40px_-18px_rgba(5,150,105,0.7)] ${className}`}
    >
      <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-white/10" aria-hidden />
      <div className="pointer-events-none absolute -right-6 -bottom-20 h-40 w-40 rounded-full bg-white/5" aria-hidden />
      <div className="relative flex items-start justify-between gap-3">
        <p className="text-[13.5px] font-medium text-white/85">Value at risk</p>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15" aria-hidden>
          <AlertTriangle size={16} />
        </span>
      </div>
      <div className="relative mt-2">
        <Money
          value={brief.valueAtRisk.total}
          calculations={brief.valueAtRisk.calculations}
          note={brief.valueAtRisk.note}
          short
          size="2xl"
          inverse
          title="How is this calculated?"
        />
        <p className="mt-1.5 text-[12px] text-white/75">of planned value, if nothing changes</p>
      </div>
      {risk && (
        <p className="relative mt-4 text-[13.5px] leading-relaxed text-white/90">
          Biggest single cause:{' '}
          <Link to={risk.href} className="font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">
            {risk.label}
          </Link>
          {risk.ref ? <span className="text-white/70"> ({risk.ref})</span> : null}. {risk.reason}
        </p>
      )}
      <div className="relative mt-auto flex items-end justify-between gap-3 pt-5">
        {risk && (
          <Link
            to={`${ROUTES.simulator}?target=${risk.targetId}&days=${brief.recommendation?.slipDays ?? 30}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[12.5px] font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-50"
          >
            Show me why <ArrowRight size={14} />
          </Link>
        )}
        {trend && trend.length > 1 && <Sparkline data={trend} color="rgba(255,255,255,0.9)" width={120} height={36} label="Value at risk, recent weeks" />}
      </div>
    </section>
  )
}

function KpiTile({ kpi, footnote }: { kpi: KpiView; footnote?: string }) {
  const Icon = KPI_ICON[kpi.id] ?? Target
  const better = kpi.delta === 0 ? null : (kpi.delta > 0) === kpi.upIsGood
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <Link to={kpi.href} className="text-[13px] font-medium text-slate-500 hover:text-slate-800">
          {kpi.label}
        </Link>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600" aria-hidden>
          <Icon size={16} />
        </span>
      </div>
      <div className="mt-2">
        {kpi.format === 'usd' ? (
          <Money value={kpi.value} calculations={kpi.calculations ?? []} note={kpi.formulaNote} short size="xl" />
        ) : (
          <span className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">{kpi.format === 'pct' ? pct(kpi.value) : kpi.value}</span>
        )}
      </div>
      <div className="mt-auto flex items-end justify-between gap-2 pt-3">
        <span className="flex min-w-0 items-center gap-2 text-[12px] text-slate-500">
          {better === null ? (
            <Pill>No change</Pill>
          ) : (
            <Pill tone={better ? 'healthy' : 'critical'} icon={kpi.delta > 0 ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}>
              {Math.abs(kpi.delta)}%
            </Pill>
          )}
          <span className="truncate">{footnote ?? 'vs last month'}</span>
        </span>
        {kpi.trend.length > 1 && <Sparkline data={kpi.trend} color={better === false ? '#F43F5E' : '#10B981'} width={72} height={26} label={`${kpi.label} trend`} />}
      </div>
    </Card>
  )
}

function BriefActions({ brief }: { brief: BriefView }) {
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

  if (!platform.rovo && !canPublish) return null
  return (
    <div className="flex flex-wrap gap-2">
      {platform.rovo && (
        <Button icon={<Bot size={14} />} onClick={() => void askRovo()} className="rounded-full">
          Brief me in Rovo
        </Button>
      )}
      {canPublish && (
        <Button variant="primary" icon={<FileText size={14} />} onClick={() => void publish()} disabled={publishing} className="rounded-full">
          {publishing ? 'Publishing…' : 'Publish brief to Confluence'}
        </Button>
      )}
    </div>
  )
}

// ── Middle: what to do ─────────────────────────────────────────────────────

function Recommendation({ brief, className = '' }: { brief: BriefView; className?: string }) {
  const [open, setOpen] = useState(false)
  const [created, setCreated] = useState<string | null>(null)
  const r = brief.recommendation
  if (!r) {
    return (
      <Card className={className}>
        <EmptyState icon={<CheckCircle2 size={18} />} title="Nothing to approve" body="No recovery action is needed right now." />
      </Card>
    )
  }
  return (
    <Card className={`flex flex-col p-5 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[12px] font-semibold tracking-[0.06em] text-emerald-700 uppercase">What we recommend</p>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600" aria-hidden>
          <ShieldCheck size={16} />
        </span>
      </div>
      <h2 className="mt-1 text-[19px] font-semibold tracking-tight text-slate-900">{r.title}</h2>
      <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600">{r.description}</p>

      <dl className="mt-4 grid grid-cols-3 gap-2">
        <Fact label="Days won back" value={`${r.daysRecovered} of ${r.slipDays}`} />
        <div className="rounded-xl bg-slate-50 px-3 py-2.5">
          <dt className="text-[11.5px] text-slate-500">Saves</dt>
          <dd className="mt-0.5">
            <Money value={r.avoided.result} calculations={[r.avoided]} short size="lg" title="How is this worked out?" />
          </dd>
        </div>
        <Fact label="Cost" value={r.cost.result === 0 ? '$0' : usd(r.cost.result)} />
      </dl>

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
        {created ? (
          <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-emerald-700">
            <CheckCircle2 size={15} /> Approved: {created} created in Jira
          </span>
        ) : (
          <Button variant="primary" size="md" icon={<ShieldCheck size={15} />} onClick={() => setOpen(true)} className="rounded-full">
            Approve
          </Button>
        )}
        <Button size="md" to={`${ROUTES.simulator}?target=${r.targetId}&days=${r.slipDays}`} icon={<ArrowRight size={14} />} className="rounded-full">
          See the options
        </Button>
        <span className="text-[11.5px] text-slate-500">Nothing is created in Jira until you confirm.</span>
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

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
      <dt className="text-[11.5px] text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-xl font-semibold text-slate-900 tabular-nums">{value}</dd>
    </div>
  )
}

function AwaitingYou({ brief }: { brief: BriefView }) {
  return (
    <Card padded={false} className="h-full">
      <div className="px-5 pt-5">
        <CardHeader title="Waiting on you" actions={<Pill tone="watch">{brief.awaitingYou.length}</Pill>} />
      </div>
      <List>
        {brief.awaitingYou.map((d) => (
          <ListRow
            key={d.id}
            to={`${ROUTES.decisions}/${d.id}`}
            size="lg"
            label={d.title}
            trailing={
              <>
                <span className="text-[12px] text-slate-500">{d.ownerName}</span>
                <span className="text-[13px] font-medium text-slate-900">{usdShort(d.deferred)} held back</span>
              </>
            }
            chevron
          />
        ))}
      </List>
    </Card>
  )
}

// ── Below: in the persona's order ───────────────────────────────────────────

function Attention({ insights, sort }: { insights: Insight[]; sort: 'value' | 'severity' }) {
  const rank = { attention: 0, watch: 1, minor: 2 }
  const list = insights
    .filter((i) => i.severity !== 'minor')
    .sort((a, b) => (sort === 'value' ? b.valueAtRisk - a.valueAtRisk : rank[a.severity] - rank[b.severity]))
  if (!list.length) return null
  return (
    <section aria-labelledby="attention-h">
      <SectionTitle id="attention-h" title="Needs attention" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {list.map((i) => (
          <InsightCard
            key={i.id}
            insight={i}
            showAction
            extra={
              i.valueAtRisk > 0 && i.calculations ? (
                <Money value={i.valueAtRisk} calculations={i.calculations} short size="sm" title="How is this worked out?" />
              ) : undefined
            }
          />
        ))}
      </div>
    </section>
  )
}

function Goals({ goals }: { goals: GoalView[] }) {
  return (
    <section aria-labelledby="goals-h">
      <SectionTitle id="goals-h" title="Goals" />
      <div className="grid gap-4 md:grid-cols-3">
        {goals.map((g) => (
          <Card key={g.id} className="flex flex-col p-5">
            <Link to={`${ROUTES.explore}?id=${g.id}`} className="text-[14px] font-semibold text-slate-900 hover:text-emerald-700">
              {g.title}
            </Link>
            <p className="mt-0.5 text-[12px] text-slate-500">{g.owner?.name}</p>
            <div className="mt-4 flex items-center gap-2">
              <ProgressBar value={g.progressPct} tone={g.health === 'attention' ? 'rose' : g.health === 'watch' ? 'amber' : 'emerald'} label={`${g.title} progress`} />
              <span className="text-[12px] font-medium text-slate-700 tabular-nums">{g.progressPct}%</span>
            </div>
            <div className="mt-4 flex items-center justify-between">
              <StatusBadge health={g.health} />
              {g.exposure.total > 0 && (
                <span className="text-[12px] text-slate-500">
                  <Money value={g.exposure.total} calculations={g.exposure.calcs} short size="sm" /> if 30 days late
                </span>
              )}
            </div>
          </Card>
        ))}
      </div>
    </section>
  )
}

function TeamFocus({ issues }: { issues: IssueView[] }) {
  const team = getTeam('platform')
  const mine = issues.filter((i) => i.teamId === 'platform' && i.status !== 'done')
  const blocked = mine.filter((i) => i.status === 'blocked')
  return (
    <Card className="p-5">
      <CardHeader
        title={`${team.name} · ${plural(mine.length, 'open ticket')}, ${blocked.length} blocked`}
        actions={
          <Pill tone={team.capacityPct > 100 ? 'critical' : 'healthy'} icon={<Users size={10} />}>
            {team.capacityPct}% capacity
          </Pill>
        }
      />
      <List>
        {[...blocked, ...mine.filter((i) => i.status !== 'blocked')].slice(0, 8).map((i) => (
          <IssueRow key={i.key} issue={i} critical={i.critical} />
        ))}
      </List>
    </Card>
  )
}

/** The impact map, as a section of the page. `?node=` selects a tile and scrolls here. */
function MapSection() {
  const [params] = useSearchParams()
  const ref = useRef<HTMLElement>(null)
  const node = params.get('node')
  useEffect(() => {
    if (node) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [node])

  return (
    <section ref={ref} id="map" aria-labelledby="map-h" className="scroll-mt-4">
      <Card padded={false} className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-600" aria-hidden>
              <MapIcon size={16} />
            </span>
            <div>
              <h2 id="map-h" className="text-[15px] font-semibold tracking-tight text-slate-900">
                Impact map
              </h2>
              <p className="text-[12px] text-slate-500">The organisation as one picture. Select a tile to see what it connects to.</p>
            </div>
          </div>
          <ExampleFlowStrip />
        </div>
        <div className="h-[clamp(520px,72vh,760px)] border-t border-slate-100">
          <OrgMapWorkspace variant="fullscreen" />
        </div>
      </Card>
    </section>
  )
}

function SectionTitle({ id, title }: { id: string; title: string }) {
  return (
    <h2 id={id} className="mb-3 text-[16px] font-semibold tracking-tight text-slate-900">
      {title}
    </h2>
  )
}
