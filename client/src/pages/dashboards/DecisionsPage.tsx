import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BookOpen, Sparkles } from 'lucide-react'
import { PageFrame, PageHeader, RightPanel } from '../../components/shell/PageFrame'
import {
  Avatar,
  Card,
  EmptyState,
  ErrorState,
  FormulaPopover,
  IllustrativeNote,
  Money,
  Pill,
  ProgressBar,
  Segmented,
  SkeletonCard,
  type Tone,
} from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { getDecisions, deferredSummaryNow, type DecisionView } from '../../services'
import type { DecisionStatus } from '../../data/types'
import { shortDate, usd } from '../../lib/format'
import { ExternalLink } from '../../components/shared/ExternalLink'

export const DECISION_STATUS: Record<DecisionStatus, { label: string; tone: Tone }> = {
  on_track: { label: 'On track', tone: 'healthy' },
  stalled: { label: 'Stalled', tone: 'watch' },
  changed: { label: 'Changed after approval', tone: 'violet' },
  unimplemented: { label: 'Unimplemented', tone: 'critical' },
}

type Tab = 'all' | DecisionStatus

export function DecisionsPage() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) ?? 'all'
  const { data, loading, error, reload } = useAsync(getDecisions, [])
  const summary = deferredSummaryNow()

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { all: 0, on_track: 0, stalled: 0, changed: 0, unimplemented: 0 }
    for (const d of data ?? []) {
      c.all++
      c[d.status]++
    }
    return c
  }, [data])

  const rows = (data ?? []).filter((d) => tab === 'all' || d.status === tab).sort((a, b) => (b.deferred?.result ?? 0) - (a.deferred?.result ?? 0))

  return (
    <PageFrame subnav panel={<RightPanel selectedNodeId="decisions" />}>
      <div className="mx-auto max-w-[1200px] p-6">
        <PageHeader
          label="DecisionOS"
          title="Approved decisions → owners → Jira → milestones"
          description="Decisions are extracted from Confluence and traced to the work that implements them. Stalled, changed or unimplemented decisions are flagged."
          actions={
            <div className="text-right">
              <p className="text-[11px] text-slate-500">
                {summary.count} stalled {summary.threshold}+ days · value deferred
              </p>
              <Money value={summary.total} calculations={summary.calcs} size="lg" note={`${summary.calcs.length} decisions, summed = ${usd(summary.total)}`} />
            </div>
          }
        />

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Segmented<Tab>
            label="Decision status"
            value={tab}
            onChange={(t) => {
              const next = new URLSearchParams(params)
              if (t === 'all') next.delete('tab')
              else next.set('tab', t)
              setParams(next, { replace: true })
            }}
            options={[
              { value: 'all', label: 'All', count: counts.all },
              { value: 'on_track', label: 'On track', count: counts.on_track },
              { value: 'stalled', label: 'Stalled', count: counts.stalled },
              { value: 'changed', label: 'Changed', count: counts.changed },
              { value: 'unimplemented', label: 'Unimplemented', count: counts.unimplemented },
            ]}
          />
          <IllustrativeNote />
        </div>

        {loading && !data ? (
          <SkeletonCard lines={10} />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : rows.length === 0 ? (
          <EmptyState title="No decisions in this state" body="Nothing matches this filter right now." />
        ) : (
          <Card padded={false} className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Decision</th>
                  <th className="px-3 py-2.5 font-medium">Source</th>
                  <th className="px-3 py-2.5 font-medium">Owner</th>
                  <th className="px-3 py-2.5 font-medium">Approved</th>
                  <th className="px-3 py-2.5 text-center font-medium">Jira</th>
                  <th className="px-3 py-2.5 font-medium">Implementation</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Value deferred</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <DecisionRow key={d.id} d={d} />
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </PageFrame>
  )
}

function DecisionRow({ d }: { d: DecisionView }) {
  const s = DECISION_STATUS[d.status]
  const rowTint = d.status === 'stalled' ? 'bg-amber-50/40' : d.status === 'unimplemented' ? 'bg-rose-50/40' : ''
  return (
    <tr className={`border-b border-slate-100 last:border-0 hover:bg-slate-50/80 ${rowTint}`}>
      <td className="px-4 py-3">
        <Link to={`/dashboards/decisions/${d.id}`} className="group block">
          <span className="font-mono text-[10.5px] text-slate-400">{d.key}</span>
          <span className="ml-2 font-medium text-slate-800 group-hover:text-emerald-700">{d.title}</span>
        </Link>
      </td>
      <td className="px-3 py-3">
        <ExternalLink
          href={d.confluencePage.url}
          className="inline-flex items-center gap-1 text-blue-500 hover:underline"
          title={`Confluence page: ${d.confluencePage.title}`}
        >
          <BookOpen size={13} />
          <span className="max-w-[110px] truncate text-[11px]">{d.confluencePage.space}</span>
        </ExternalLink>
      </td>
      <td className="px-3 py-3">
        <span className="inline-flex items-center gap-1.5">
          <Avatar initials={d.owner?.initials} teamId={d.owner?.teamId} size={20} title={d.owner?.name} />
          <span className="text-slate-700">{d.owner?.name}</span>
        </span>
      </td>
      <td className="px-3 py-3 font-mono text-[11.5px] text-slate-600">{shortDate(d.approvedAt)}</td>
      <td className="px-3 py-3 text-center font-mono text-[11.5px] text-slate-700">{d.linkedIssueKeys.length}</td>
      <td className="px-3 py-3">
        <div className="flex w-36 items-center gap-2">
          <ProgressBar
            value={d.progressPct}
            tone={d.status === 'on_track' ? 'emerald' : d.status === 'unimplemented' ? 'rose' : 'amber'}
            label={`${d.title} implementation progress`}
          />
          <span className="font-mono text-[11px] text-slate-500">{d.progressPct}%</span>
        </div>
      </td>
      <td className="px-3 py-3">
        <div className="flex flex-col items-start gap-1">
          <Pill tone={s.tone}>{s.label}</Pill>
          {d.stalledByRule && (
            <span className="text-[10.5px] text-slate-500">no update {d.daysSinceUpdate}d</span>
          )}
        </div>
      </td>
      <td className="px-4 py-3 text-right">
        {d.deferred ? (
          <Money value={d.deferred.result} calculations={[d.deferred]} short size="sm" />
        ) : (
          <span className="inline-flex items-center gap-1 font-mono text-[11.5px] text-slate-400">
            $0
            <FormulaPopover
              calculations={[
                {
                  id: `zero-${d.id}`,
                  label: `${d.key} deferred value`,
                  category: 'deferred',
                  expression: `On track (updated ${d.daysSinceUpdate} days ago, below the stall threshold) = $0`,
                  result: 0,
                  inputs: [{ label: 'Value at stake per day', value: usd(d.valuePerDay) }],
                },
              ]}
            />
          </span>
        )}
        {d.status === 'changed' && (
          <span className="mt-1 flex items-center justify-end gap-1 text-[10px] text-violet-500">
            <Sparkles size={9} /> diff available
          </span>
        )}
      </td>
    </tr>
  )
}
