import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowUpRight, Minus, Sparkles, Users } from 'lucide-react'
import { PageFrame, PageHeader } from '../components/shell/PageFrame'
import {
  Avatar,
  Card,
  CardHeader,
  ErrorState,
  GradePill,
  IllustrativeNote,
  InsightCard,
  Money,
  PageSkeleton,
  Pill,
  ProgressBar,
  Sparkline,
  StatusBadge,
} from '../components/ui'
import { ActivityFeed } from '../components/shared/ActivityFeed'
import { MapPreview } from '../components/shared/MapPreview'
import { useAsync } from '../hooks/useAsync'
import { getHome, getPerson, getTeam, type GoalView, type IssueView, type KpiView } from '../services'
import { useAppState } from '../state/AppState'
import type { HomeSection } from '../state/personas'
import { pct, plural, usdShort } from '../lib/format'
import { ISSUE_STATUS_LABEL } from '../data/issues'
import { StartGuideButton } from '../guide/GuidePanel'
import { usePlatform } from '../forge/Platform'

function greeting(): string {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export function HomePage() {
  const { data, loading, error, reload } = useAsync(getHome, [])
  const { personaConfig } = useAppState()
  // Week-over-week history is only recorded for the demo workspace; live mode shows today's figure alone.
  const history = usePlatform().context?.mode !== 'live'

  if (loading && !data) {
    return (
      <PageFrame>
        <div className="mx-auto max-w-[1200px] p-6">
          <PageSkeleton cards={5} label="Loading overview" />
        </div>
      </PageFrame>
    )
  }
  if (error || !data) {
    return (
      <PageFrame>
        <div className="p-6">
          <ErrorState error={error} onRetry={reload} />
        </div>
      </PageFrame>
    )
  }

  const person = getPerson(personaConfig.personId)
  const kpis = [...data.kpis].sort((a, b) => personaConfig.kpiOrder.indexOf(a.id) - personaConfig.kpiOrder.indexOf(b.id))
  const insights = [...data.insights].sort((a, b) => {
    if (personaConfig.insightSort === 'value') return b.valueAtRisk - a.valueAtRisk
    const rank = { attention: 0, watch: 1, minor: 2 }
    return rank[a.severity] - rank[b.severity]
  })
  const risks = data.insights.filter((i) => i.severity !== 'minor').length
  const awaiting = data.decisions.filter((d) => d.deferred && d.escalation?.to === personaConfig.personId)

  const sections: Record<HomeSection, ReactNode> = {
    attention: (
      <Card key="attention">
        <CardHeader
          label="Needs your attention"
          title={personaConfig.insightSort === 'value' ? 'Ranked by $ at risk' : 'Ranked by severity'}
          actions={<IllustrativeNote />}
        />
        <div className="grid gap-3 lg:grid-cols-2">
          {insights.map((i, idx) => (
            <InsightCard
              key={i.id}
              insight={i}
              rank={idx + 1}
              showAction
              extra={
                i.valueAtRisk > 0 && i.calculations ? (
                  <Money value={i.valueAtRisk} calculations={i.calculations} short size="sm" title="Value at risk — how is this calculated?" />
                ) : undefined
              }
            />
          ))}
        </div>
      </Card>
    ),
    goals: (
      <section key="goals" aria-labelledby="goals-h">
        <div className="mb-2 flex items-center justify-between">
          <h2 id="goals-h" className="font-mono text-[11px] font-medium tracking-[0.14em] text-slate-500 uppercase">
            Strategic goals
          </h2>
          <Link to="/dashboards/impact-chain" className="text-xs font-medium text-emerald-600 hover:underline">
            Open ImpactChain
          </Link>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {data.goals.map((g) => (
            <GoalCard key={g.id} goal={g} />
          ))}
        </div>
      </section>
    ),
    team: <TeamFocus key="team" issues={data.issues} />,
    activity: (
      <Card key="activity">
        <CardHeader label="Recent activity" title="What changed" />
        <ActivityFeed items={data.activity} />
      </Card>
    ),
    map: (
      <Card key="map">
        <CardHeader label="Impact map" title="Organisational graph" />
        <MapPreview />
      </Card>
    ),
  }

  return (
    <PageFrame>
      <div className="mx-auto max-w-[1200px] p-6">
        <PageHeader
          label={`Home · viewing as ${personaConfig.label}`}
          title={`${greeting()}, ${person?.name.split(' ')[0] ?? 'there'}`}
          actions={<StartGuideButton variant="primary" label="Walk through a real example" />}
          description={
            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
              <Sparkles size={13} className="text-emerald-500" aria-hidden />
              <span>
                <strong className="font-semibold text-slate-700">{plural(risks, 'risk')} need attention this week</strong> ·{' '}
                {usdShort(data.deferred.total)} value deferred · {plural(awaiting.length, 'decision')} awaiting you
              </span>
              <span className="text-[11px] text-slate-400">({personaConfig.emphasis})</span>
            </span>
          }
        />

        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {kpis.map((k) => (
            <KpiCard key={k.id} kpi={k} history={history} />
          ))}
        </div>

        <div className="space-y-6">{personaConfig.homeOrder.map((s) => sections[s])}</div>
      </div>
    </PageFrame>
  )
}

function KpiCard({ kpi, history }: { kpi: KpiView; history: boolean }) {
  const good = kpi.delta === 0 ? null : kpi.delta > 0 === kpi.upIsGood
  const DeltaIcon = kpi.delta === 0 ? Minus : kpi.delta > 0 ? ArrowUpRight : ArrowDownRight
  const deltaText = kpi.format === 'usd' ? `${kpi.delta > 0 ? '+' : ''}${kpi.delta}%` : `${kpi.delta > 0 ? '+' : ''}${kpi.delta}`
  return (
    <Card padded={false} className="p-3.5" interactive>
      <Link to={kpi.href} className="block text-[11.5px] leading-tight font-medium text-slate-500 hover:text-slate-800">
        {kpi.label}
      </Link>
      <div className="mt-2 flex items-end justify-between gap-2">
        {kpi.format === 'usd' ? (
          <Money value={kpi.value} calculations={kpi.calculations ?? []} note={kpi.formulaNote} short size="lg" />
        ) : (
          <span className="font-mono text-xl font-medium text-slate-900 tabular-nums">
            {kpi.format === 'pct' ? pct(kpi.value) : kpi.value}
          </span>
        )}
        {history && (
          <Sparkline
            data={kpi.trend}
            label={`${kpi.label} trend over 8 weeks`}
            color={good === false ? '#F87171' : good ? '#10B981' : '#94A3B8'}
            width={72}
            height={26}
          />
        )}
      </div>
      {history && (
        <p
          className={`mt-1.5 inline-flex items-center gap-0.5 font-mono text-[10.5px] ${
            good === null ? 'text-slate-400' : good ? 'text-emerald-600' : 'text-rose-500'
          }`}
        >
          <DeltaIcon size={11} />
          {deltaText} vs last week
        </p>
      )}
    </Card>
  )
}

function GoalCard({ goal }: { goal: GoalView }) {
  return (
    <Card interactive className="flex flex-col">
      <div className="flex items-start justify-between gap-2">
        <Link to={`/explore?id=${goal.id}`} className="text-[13.5px] font-semibold text-slate-900 hover:text-emerald-700">
          {goal.title}
        </Link>
        <GradePill grade={goal.grade} note={goal.health === 'watch' ? 'watch' : undefined} />
      </div>
      <p className="mt-0.5 text-[11px] text-slate-500">
        {goal.quarter} · owner {goal.owner?.name}
      </p>
      <div className="mt-3 flex items-center gap-2">
        <ProgressBar
          value={goal.progressPct}
          tone={goal.health === 'attention' ? 'rose' : goal.health === 'watch' ? 'amber' : 'emerald'}
          label={`${goal.title} progress`}
        />
        <span className="font-mono text-[11px] text-slate-600">{goal.progressPct}%</span>
      </div>
      <div className="mt-3 flex items-end justify-between border-t border-slate-100 pt-2.5">
        <div>
          <p className="text-[10.5px] text-slate-400">Linked initiatives</p>
          <p className="font-mono text-sm text-slate-800">{goal.initiatives.length}</p>
        </div>
        <div className="text-right">
          <p className="text-[10.5px] text-slate-400">30-day slip exposure</p>
          <Money value={goal.exposure.total} calculations={goal.exposure.calcs} short size="sm" />
        </div>
      </div>
      <StatusBadge health={goal.health} className="mt-2 self-start" />
    </Card>
  )
}

function TeamFocus({ issues }: { issues: IssueView[] }) {
  const team = getTeam('platform')
  const mine = issues.filter((i) => i.teamId === 'platform' && i.status !== 'done')
  const blocked = mine.filter((i) => i.status === 'blocked')
  return (
    <Card>
      <CardHeader
        label="Your team"
        title={`${team.name} · ${mine.length} open tickets, ${blocked.length} blocked`}
        actions={
          <Pill tone={team.capacityPct > 100 ? 'critical' : 'healthy'} icon={<Users size={10} />}>
            {team.capacityPct}% capacity
          </Pill>
        }
      />
      <ul className="divide-y divide-slate-100">
        {[...blocked, ...mine.filter((i) => i.status !== 'blocked')].slice(0, 8).map((i) => (
          <li key={i.key} className="flex items-center gap-3 py-2">
            <Link to={`/boards?issue=${i.key}`} className="font-mono text-[11px] text-blue-500 hover:underline">
              {i.key}
            </Link>
            <span className="min-w-0 flex-1 truncate text-[12.5px] text-slate-700">{i.title}</span>
            {i.critical && <Pill tone="critical">Critical path</Pill>}
            <Pill tone={i.status === 'blocked' ? 'critical' : 'neutral'}>{ISSUE_STATUS_LABEL[i.status]}</Pill>
            <Avatar initials={i.assignee?.initials} teamId={i.assignee?.teamId} title={i.assignee?.name ?? 'Unassigned'} />
          </li>
        ))}
      </ul>
    </Card>
  )
}
