import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRightLeft, CalendarClock, CircleDot, Play, Sparkles, UserRound } from 'lucide-react'
import { Avatar, Button, Card, Drawer, ErrorState, IllustrativeNote, Money, Pill, SectionLabel, Skeleton } from '../ui'
import { FlowGraph, buildFlow } from '../graph/FlowGraph'
import { toEntity, edgesAmong } from '../shared/impactGraph'
import { useAsync } from '../../hooks/useAsync'
import { getIssue, getTeam, personName, siteBaseUrl, simulateNow, type IssueView } from '../../services'
import { ISSUE_STATUS_LABEL } from '../../data/issues'
import { shortDate } from '../../lib/format'
import { daysTone } from './TicketCard'
import type { GraphEntity } from '../../data/types'
import { ExternalLink } from '../shared/ExternalLink'

export function TicketDrawer({ issueKey, onClose }: { issueKey: string | null; onClose: () => void }) {
  const { data, loading, error, reload } = useAsync(() => (issueKey ? getIssue(issueKey) : Promise.resolve(null)), [issueKey])
  return (
    <Drawer
      open={Boolean(issueKey)}
      onClose={onClose}
      width={560}
      title={
        data ? (
          <span className="flex items-center gap-2">
            <span className="font-mono text-[12px] text-blue-500">{data.key}</span>
            <span className="truncate">{data.title}</span>
          </span>
        ) : (
          issueKey
        )
      }
      subtitle={data ? `${data.type} · ${data.epic.title} · ${data.initiative.title}` : undefined}
      footer={
        data && (
          <div className="flex items-center justify-between gap-2">
            <ExternalLink href={`${siteBaseUrl()}/browse/${data.key}`} className="text-xs text-blue-500 hover:underline">
              Open in Jira ↗
            </ExternalLink>
            <Button variant="primary" to={`/simulator?target=${data.key}&days=14`} icon={<Play size={13} />}>
              Simulate delay
            </Button>
          </div>
        )
      }
    >
      {loading && !data ? (
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-56" />
          <Skeleton className="h-32" />
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data ? (
        <TicketDetail issue={data} />
      ) : null}
    </Drawer>
  )
}

function TicketDetail({ issue }: { issue: IssueView }) {
  const two = useMemo(() => simulateNow(issue.key, 14), [issue])
  const flow = useMemo(() => {
    // Keep the neighbourhood readable: direct blockers, then two hops downstream.
    const downstream = simulateNow(issue.key, 7).affected.filter((a) => a.depth <= 2)
    const rank = new Map<string, number>()
    for (const b of issue.blockedBy) rank.set(b, 0)
    for (const a of downstream) rank.set(a.id, a.depth + 1)
    const ids = new Set(rank.keys())
    const entities = [...ids].map(toEntity).filter((e): e is GraphEntity => Boolean(e))
    return buildFlow({
      entities,
      relationships: edgesAmong(ids),
      size: 'sm',
      colGap: 170,
      rowGap: 135,
      rankOf: (e) => rank.get(e.id),
      nodeData: (e) => ({ selected: e.id === issue.key, pulse: e.id === issue.key && issue.status === 'blocked' }),
    })
  }, [issue])

  return (
    <div className="space-y-4">
      {issue.aiFlagged && (
        <div className="flex gap-2 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 p-3 text-[12.5px] text-emerald-900">
          <Sparkles size={14} className="mt-0.5 shrink-0 text-emerald-600" />
          <span>
            <strong className="font-semibold">AI flag:</strong> {issue.aiFlagReason}
          </span>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-surface p-3.5 text-[12px]">
        <Fact label="Status" icon={CircleDot}>
          <Pill tone={issue.status === 'blocked' ? 'critical' : issue.status === 'done' ? 'healthy' : 'neutral'}>{ISSUE_STATUS_LABEL[issue.status]}</Pill>
          <span className={`ml-2 font-mono text-[11px] ${daysTone(issue.daysInStatus)}`}>{issue.daysInStatus}d</span>
        </Fact>
        <Fact label="Assignee" icon={UserRound}>
          <span className="inline-flex items-center gap-1.5">
            <Avatar initials={issue.assignee?.initials} teamId={issue.assignee?.teamId} size={18} title={issue.assignee?.name} />
            {issue.assignee?.name ?? <span className="text-rose-500">Unassigned</span>}
          </span>
        </Fact>
        <Fact label="Team" icon={UserRound}>
          {getTeam(issue.teamId).name} · {getTeam(issue.teamId).capacityPct}% capacity
        </Fact>
        <Fact label="Due" icon={CalendarClock}>
          <span className="font-mono">{shortDate(issue.dueDate)}</span>
        </Fact>
        <Fact label="Blocked by" icon={ArrowRightLeft}>
          {issue.blockedBy.length ? issue.blockedBy.map((k) => <IssueLink key={k} k={k} />) : <span className="text-slate-400">—</span>}
        </Fact>
        <Fact label="Blocks" icon={ArrowRightLeft}>
          {issue.blocks.length ? issue.blocks.map((k) => <IssueLink key={k} k={k} />) : <span className="text-slate-400">—</span>}
        </Fact>
      </dl>

      <div>
        <SectionLabel className="mb-1.5">Dependencies · upstream → downstream</SectionLabel>
        <div className="h-[230px] overflow-hidden rounded-xl border border-slate-200 bg-canvas">
          <FlowGraph nodes={flow.nodes} edges={flow.edges} controls={false} ariaLabel={`Dependencies of ${issue.key}`} fitKey={issue.key} fitPadding={0.12} />
        </div>
      </div>

      {issue.decision && (
        <Card padded={false} className="p-3">
          <SectionLabel>Linked decision</SectionLabel>
          <Link to={`/dashboards/decisions/${issue.decision.id}`} className="mt-1 block text-[13px] font-medium text-slate-800 hover:text-emerald-700">
            <span className="mr-1.5 font-mono text-[11px] text-slate-400">{issue.decision.key}</span>
            {issue.decision.title}
          </Link>
          <p className="mt-0.5 text-[11px] text-slate-500">Owner {personName(issue.decision.ownerId)}</p>
        </Card>
      )}

      <Card padded={false} className="p-3">
        <SectionLabel>Business impact</SectionLabel>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <div>
            <p className="text-[11px] text-slate-500">Per day of slip</p>
            <Money value={issue.perDay.totals.total} calculations={issue.perDay.calculations} size="lg" />
          </div>
          <div>
            <p className="text-[11px] text-slate-500">If it slips 14 days</p>
            <Money value={two.totals.total} calculations={two.calculations} size="lg" />
          </div>
        </div>
        <IllustrativeNote className="mt-2" />
      </Card>

      <div>
        <SectionLabel className="mb-2">History</SectionLabel>
        <ol className="relative space-y-2.5 border-l border-slate-200 pl-4">
          {[...issue.history].reverse().map((h, i) => (
            <li key={i} className="relative text-[12px]">
              <span className="absolute top-1.5 -left-[21px] h-2 w-2 rounded-full bg-slate-300 ring-4 ring-canvas-subtle" />
              <p className="font-mono text-[10.5px] text-slate-400">{shortDate(h.date)}</p>
              <p className="text-slate-700">
                {h.kind === 'created' && <>Created by {personName(h.by)}</>}
                {h.kind === 'status' && (
                  <>
                    {h.from} → <strong className="font-medium">{h.to}</strong> · {personName(h.by)}
                  </>
                )}
                {h.kind === 'due' && (
                  <>
                    Due date moved <span className="font-mono">{h.from}</span> → <span className="font-mono text-rose-500">{h.to}</span> ·{' '}
                    {personName(h.by)}
                  </>
                )}
                {h.kind === 'assignee' && (
                  <>
                    Assignee {personName(h.from)} → {h.to} · {personName(h.by)}
                  </>
                )}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

function Fact({ label, icon: Icon, children }: { label: string; icon: typeof CircleDot; children: ReactNode }) {
  return (
    <div>
      <dt className="flex items-center gap-1 text-[10.5px] text-slate-500">
        <Icon size={11} /> {label}
      </dt>
      <dd className="mt-1 flex flex-wrap items-center gap-1 text-slate-700">{children}</dd>
    </div>
  )
}

function IssueLink({ k }: { k: string }) {
  return (
    <Link to={`/boards?issue=${k}`} className="font-mono text-[11px] text-blue-500 hover:underline">
      {k}
    </Link>
  )
}
