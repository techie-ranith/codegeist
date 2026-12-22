import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageFrame, PageHeader } from '../../components/shell/PageFrame'
import {
  Card,
  EmptyState,
  ErrorState,
  Money,
  Pill,
  Segmented,
  SkeletonCard,
  type Tone } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { getDecisions, deferredSummaryNow, type DecisionView } from '../../services'
import type { DecisionStatus } from '../../data/types'
import { shortDate, usd } from '../../lib/format'

export const DECISION_STATUS: Record<DecisionStatus, { label: string; tone: Tone }> = {
  on_track: { label: 'On track', tone: 'healthy' },
  stalled: { label: 'Stalled', tone: 'watch' },
  changed: { label: 'Changed after approval', tone: 'violet' },
  unimplemented: { label: 'Unimplemented', tone: 'critical' },
}

type Tab = 'all' | DecisionStatus

/**
 * A decision that is off track but worth $0 a day can never show as holding
 * anything back. Live decisions start that way until someone enters a value, so
 * this is flagged rather than left as a quiet "—". On-track decisions at $0 are
 * fine: nothing is being deferred.
 */
export const needsValue = (d: { status: DecisionStatus; valuePerDay: number }) => d.status !== 'on_track' && d.valuePerDay === 0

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

  const unvalued = (data ?? []).filter(needsValue)

  const rows = (data ?? []).filter((d) => tab === 'all' || d.status === tab).sort((a, b) => (b.deferred?.result ?? 0) - (a.deferred?.result ?? 0))

  return (
    <PageFrame>
      <div className="mx-auto max-w-[1200px] p-6">
        <PageHeader
          title="Decisions"
          description={
            summary.count ? (
              <>
                {summary.count} approved decision{summary.count === 1 ? ' has' : 's have'} had no update for {summary.threshold}+ days, holding back{' '}
                <Money value={summary.total} calculations={summary.calcs} size="sm" note={`${summary.calcs.length} decisions, summed = ${usd(summary.total)}`} />.
              </>
            ) : (
              'Every approved decision has had a recent update.'
            )
          }
        />

        {unvalued.length > 0 && (
          <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800">
            <strong className="font-semibold">
              {unvalued.length} decision{unvalued.length === 1 ? ' has' : 's have'} no value per day
            </strong>{' '}
            yet, so {unvalued.length === 1 ? 'its delay shows' : 'their delays show'} as costing nothing. Open one and enter what a day of delay is worth.
          </p>
        )}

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
              { value: 'all' as Tab, label: 'All', count: counts.all },
              { value: 'stalled' as Tab, label: 'Stalled', count: counts.stalled },
              { value: 'on_track' as Tab, label: 'On track', count: counts.on_track },
              { value: 'changed' as Tab, label: 'Changed', count: counts.changed },
              { value: 'unimplemented' as Tab, label: 'No work yet', count: counts.unimplemented },
            ].filter((o) => o.value === 'all' || o.value === tab || o.count > 0)}
          />
        </div>

        {loading && !data ? (
          <SkeletonCard lines={10} />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : rows.length === 0 ? (
          <EmptyState title="No decisions in this state" body="Nothing matches this filter right now." />
        ) : (
          <Card padded={false} className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 text-[11.5px] text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Decision</th>
                  <th className="px-3 py-2.5 font-medium">Owner</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Held back</th>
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
  return (
    <tr className="border-b border-slate-100 last:border-0 hover:bg-slate-50/80">
      <td className="px-4 py-3">
        <Link to={`/dashboards/decisions/${d.id}`} className="group block">
          <span className="font-medium text-slate-800 group-hover:text-emerald-700">{d.title}</span>
          <span className="mt-0.5 block text-[11.5px] text-slate-400">
            {d.key} · approved {shortDate(d.approvedAt)}
          </span>
        </Link>
      </td>
      <td className="px-3 py-3 text-slate-700">{d.owner?.name}</td>
      <td className="px-3 py-3">
        <Pill tone={s.tone}>{s.label}</Pill>
        {d.stalledByRule && <span className="ml-2 text-[11.5px] text-slate-500">no update in {d.daysSinceUpdate} days</span>}
      </td>
      <td className="px-4 py-3 text-right">
        {needsValue(d) ? (
          <Link to={`/dashboards/decisions/${d.id}`}>
            <Pill tone="watch">Set value</Pill>
          </Link>
        ) : d.deferred ? (
          <Money value={d.deferred.result} calculations={[d.deferred]} short size="sm" />
        ) : (
          <span className="text-slate-300">—</span>
        )}
      </td>
    </tr>
  )
}
