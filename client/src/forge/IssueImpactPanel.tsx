/**
 * The Jira issue panel: what slipping *this* issue costs, and what it's tangled with.
 * A compact view over the same engine as the full app — the issue key comes from
 * the Forge mount context. Custom UI iframes size themselves to their content.
 */
import { useMemo, useState } from 'react'
import { Card, EmptyState, IllustrativeNote, Money, Pill, SectionLabel, Segmented } from '../components/ui'
import { IssueStatusPill } from '../components/shared/IssueRow'
import { describeNode, issuesNow, personName, simulateNow } from '../services'
import { getState, useStoreVersion } from '../services/store'
import { usePlatform } from './Platform'

const DAYS = [7, 14, 30] as const

export function IssueImpactPanel({ issueKey }: { issueKey?: string }) {
  const { context } = usePlatform()
  const version = useStoreVersion()
  const [days, setDays] = useState<(typeof DAYS)[number]>(14)

  const issue = useMemo(() => (issueKey ? issuesNow().find((i) => i.key === issueKey) : undefined), [issueKey, version])
  const result = useMemo(() => (issue ? simulateNow(issue.key, days) : null), [issue, days, version])

  if (!issueKey || !issue || !result) {
    const demo = context?.mode !== 'live'
    return (
      <div className="p-3">
        <EmptyState
          title={issueKey ? `${issueKey} isn’t in the ImpactMesh workspace` : 'No issue in view'}
          body={
            context?.mode === 'live' && context.liveError
              ? `ImpactMesh couldn’t read this site’s live data: ${context.liveError}`
              : demo
              ? 'ImpactMesh is showing its demo workspace. Turn on live mode in ImpactMesh → Admin → Connections to analyse this site’s Jira issues.'
              : 'It may be outside the projects ImpactMesh reads, or beyond the live-read limit. Check Admin → Connections.'
          }
        />
      </div>
    )
  }

  const downstream = result.affected.filter((a) => a.depth > 0).sort((a, b) => b.delayDays - a.delayDays)
  const all = getState().issues
  const blocking = issue.blocks.map((k) => all.find((i) => i.key === k)).filter(Boolean)

  return (
    <div className="space-y-3 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <IssueStatusPill status={issue.status} />
        {issue.critical && <Pill tone="watch">Critical path</Pill>}
        <span className="text-xs text-slate-500">
          {issue.epic.title} · {personName(issue.assigneeId)} · {issue.daysInStatus} days in status
        </span>
      </div>

      <Card>
        <div className="flex items-center justify-between gap-3">
          <SectionLabel>If this slips</SectionLabel>
          <Segmented
            label="Slip length"
            size="xs"
            value={String(days)}
            onChange={(v) => setDays(Number(v) as (typeof DAYS)[number])}
            options={DAYS.map((d) => ({ value: String(d), label: `${d}d` }))}
          />
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <Money value={result.totals.total} calculations={result.calculations} size="lg" title={`${days}-day slip of ${issue.key}`} />
          <span className="text-xs text-slate-500">exposure · {downstream.length} items delayed downstream</span>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Each day of slip costs about <Money value={issue.perDay.totals.total} calculations={issue.perDay.calculations} size="sm" /> through the
          dependency chain.
        </p>
      </Card>

      {downstream.length > 0 && (
        <div>
          <SectionLabel>Delay reaches</SectionLabel>
          <ul className="mt-1 space-y-1">
            {downstream.slice(0, 6).map((a) => (
              <li key={a.id} className="flex justify-between gap-3 text-xs">
                <span className="truncate text-slate-700">{describeNode(a.id)?.label ?? a.id}</span>
                <span className="shrink-0 font-mono text-slate-500 tabular-nums">+{a.delayDays}d</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(issue.blockedBy.length > 0 || blocking.length > 0) && (
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <SectionLabel>Blocked by</SectionLabel>
            <p className="mt-1 font-mono text-slate-700">{issue.blockedBy.join(', ') || '—'}</p>
          </div>
          <div>
            <SectionLabel>Blocks</SectionLabel>
            <p className="mt-1 font-mono text-slate-700">{issue.blocks.join(', ') || '—'}</p>
          </div>
        </div>
      )}

      <IllustrativeNote />
    </div>
  )
}
