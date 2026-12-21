import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, BookOpen, CalendarClock, CheckCircle2, Flag, GitCommitVertical, Megaphone, Play, Ticket } from 'lucide-react'
import { PageFrame, PageHeader, RightPanel } from '../../components/shell/PageFrame'
import {
  AiTag,
  Avatar,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  IllustrativeNote,
  Money,
  PageSkeleton,
  Pill,
  ProgressBar,
  useToast,
} from '../../components/ui'
import { JiraApproveModal } from '../../components/shared/JiraApproveModal'
import { useAsync } from '../../hooks/useAsync'
import {
  acceptRelationship,
  describeNode,
  getDecision,
  getPerson,
  personName,
  rejectRelationship,
  rulesNow,
  updateDecisionValue,
  type DecisionTimelineEvent,
  type JiraDraft,
} from '../../services'
import { DECISION_STATUS } from './DecisionsPage'
import { ISSUE_STATUS_LABEL } from '../../data/issues'
import { daysBetween, shortDate } from '../../lib/format'
import { TODAY } from '../../data/org'
import { ExternalLink } from '../../components/shared/ExternalLink'
import { useCan } from '../../forge/Platform'
import { useWrite } from '../../hooks/useWrite'
import { FieldInput } from '../../components/shared/FieldInput'

const EVENT_ICON = {
  approved: { icon: CheckCircle2, cls: 'bg-emerald-50 text-emerald-600' },
  task: { icon: Ticket, cls: 'bg-blue-50 text-blue-500' },
  change: { icon: GitCommitVertical, cls: 'bg-violet-50 text-violet-500' },
  milestone: { icon: Flag, cls: 'bg-amber-50 text-amber-600' },
  today: { icon: CalendarClock, cls: 'bg-ink text-white' },
}

export function DecisionDetailPage() {
  const { id = '' } = useParams()
  const { data, loading, error, reload } = useAsync(() => getDecision(id), [id])
  const [draft, setDraft] = useState<JiraDraft | null>(null)
  const toast = useToast()
  const run = useWrite()
  const canReview = useCan('relationships.review')
  const canEditValue = useCan('financials.edit')

  if (loading && !data) {
    return (
      <PageFrame subnav>
        <div className="mx-auto max-w-[1100px] p-6">
          <PageSkeleton cards={2} label="Loading decision" />
        </div>
      </PageFrame>
    )
  }
  if (error || !data) {
    return (
      <PageFrame subnav>
        <div className="mx-auto max-w-[1100px] p-6">
          <BackLink />
          <ErrorState error={error} onRetry={reload} title="Decision not found" />
        </div>
      </PageFrame>
    )
  }

  const { decision: d, issues, epics, milestone, timeline, aiLinks } = data
  const status = DECISION_STATUS[d.status]
  const escalateTo = getPerson(d.escalation?.to)
  const project = (issues[0]?.key ?? epics[0]?.key ?? 'PLAT-0').split('-')[0]
  const start = d.approvedAt
  const end = milestone?.dueDate ?? TODAY
  const span = Math.max(1, daysBetween(start, end))
  const elapsed = Math.min(100, Math.max(0, (daysBetween(start, TODAY) / span) * 100))

  return (
    <PageFrame subnav panel={<RightPanel selectedNodeId="decisions" />}>
      <div className="mx-auto max-w-[1100px] p-6">
        <BackLink />
        <PageHeader
          label={`DecisionOS · ${d.key}`}
          title={d.title}
          description={
            <span className="inline-flex flex-wrap items-center gap-2">
              <Pill tone={status.tone}>{status.label}</Pill>
              <span className="inline-flex items-center gap-1.5">
                <Avatar initials={d.owner?.initials} teamId={d.owner?.teamId} size={18} title={d.owner?.name} /> {d.owner?.name}
              </span>
              <span className="text-slate-400">·</span>
              <span>approved {shortDate(d.approvedAt)}</span>
              <span className="text-slate-400">·</span>
              <span>last owner update {d.daysSinceUpdate} days ago</span>
            </span>
          }
          actions={
            <>
              <Button to={`/simulator?target=${d.id}&days=${Math.max(7, d.daysSinceUpdate)}`} icon={<Play size={13} />}>
                Simulate delay
              </Button>
              <div className="text-right">
                <p className="text-[11px] text-slate-500">Value deferred</p>
                {d.deferred ? (
                  <Money value={d.deferred.result} calculations={[d.deferred]} size="lg" />
                ) : (
                  <span className="font-mono text-xl text-slate-400">$0</span>
                )}
              </div>
            </>
          }
        />

        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-4">
            <Card>
              <CardHeader
                label="Decision"
                actions={
                  <>
                    <AiTag label="Extracted from Confluence" />
                    <ExternalLink
                      href={d.confluencePage.url}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-500 hover:underline"
                    >
                      <BookOpen size={12} /> {d.confluencePage.title}
                    </ExternalLink>
                  </>
                }
              />
              <blockquote className="border-l-2 border-emerald-300 pl-3 text-[13.5px] leading-relaxed text-slate-700">{d.text}</blockquote>
              <p className="mt-2 text-[11px] text-slate-400">
                Extracted from the Confluence page ({d.confluencePage.space}). Verify against the source page before acting.
              </p>
            </Card>

            <Card>
              <CardHeader label="Timeline" title="Approval → tasks → milestone" />
              <div className="mb-4">
                <div className="flex justify-between font-mono text-[10.5px] text-slate-500">
                  <span>{shortDate(start)} approved</span>
                  <span>{milestone ? `${shortDate(end)} ${milestone.title}` : 'no milestone'}</span>
                </div>
                <div className="relative mt-1.5">
                  <ProgressBar value={elapsed} tone={d.status === 'on_track' ? 'emerald' : 'amber'} label="Time elapsed since approval" />
                  <span
                    className="absolute -top-1 h-3.5 w-0.5 bg-slate-900"
                    style={{ left: `${elapsed}%` }}
                    aria-hidden
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {Math.round(elapsed)}% of the time to milestone has passed · implementation {d.progressPct}% complete
                </p>
              </div>
              <ol className="relative space-y-3 border-l border-slate-200 pl-5">
                {timeline.map((e, i) => (
                  <TimelineItem key={i} e={e} />
                ))}
              </ol>
            </Card>

            <Card>
              <CardHeader label="Linked Jira tickets" title={`${issues.length} linked`} />
              {issues.length === 0 ? (
                <EmptyState
                  icon={<Ticket size={18} />}
                  title="No Jira work linked"
                  body="This decision has no implementation tickets. Create an epic or task and link it so progress can be tracked."
                  action={
                    <Button
                      variant="primary"
                      onClick={() =>
                        setDraft({
                          project: epics[0]?.key.split('-')[0] ?? 'GRW',
                          issueType: 'Epic',
                          summary: `Implement ${d.key}: ${d.title}`,
                          assigneeId: d.ownerId,
                          links: epics.map((e) => ({ type: 'relates to', key: e.key })),
                          labels: ['impactmesh', 'decision'],
                        })
                      }
                    >
                      Create implementation epic…
                    </Button>
                  }
                />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {issues.map((i) => {
                    const a = getPerson(i.assigneeId)
                    return (
                      <li key={i.key} className="flex items-center gap-3 py-2">
                        <Link to={`/boards?issue=${i.key}`} className="font-mono text-[11px] text-blue-500 hover:underline">
                          {i.key}
                        </Link>
                        <span className="min-w-0 flex-1 truncate text-[12.5px] text-slate-700">{i.title}</span>
                        <Pill tone={i.status === 'blocked' ? 'critical' : i.status === 'done' ? 'healthy' : 'neutral'}>
                          {ISSUE_STATUS_LABEL[i.status]}
                        </Pill>
                        <span className={`w-10 text-right font-mono text-[11px] ${i.daysInStatus > 14 ? 'text-rose-500' : i.daysInStatus > 10 ? 'text-amber-600' : 'text-slate-400'}`}>
                          {i.daysInStatus}d
                        </span>
                        <Avatar initials={a?.initials} teamId={a?.teamId} title={a?.name ?? 'Unassigned'} />
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>
          </div>

          <div className="space-y-4">
            {d.escalation && d.status !== 'on_track' && (
              <Card selected>
                <CardHeader label="Escalation recommendation" actions={<Megaphone size={14} className="text-emerald-600" />} />
                <p className="text-[13px] leading-relaxed text-slate-700">{d.escalation.recommendation}</p>
                <p className="mt-2 text-[11.5px] text-slate-500">
                  Escalate to <strong className="font-medium text-slate-700">{escalateTo?.name}</strong> ({escalateTo?.role})
                </p>
                <Button
                  variant="primary"
                  className="mt-3"
                  onClick={() =>
                    setDraft({
                      project,
                      issueType: 'Task',
                      summary: `Escalation: ${d.key} ${d.title}`,
                      assigneeId: d.escalation!.to,
                      links: d.linkedIssueKeys.map((k) => ({ type: 'relates to', key: k })),
                      labels: ['impactmesh', 'escalation'],
                    })
                  }
                >
                  Approve escalation…
                </Button>
              </Card>
            )}

            <Card>
              <CardHeader
                label="Value at stake"
                title="What one day of delay is worth"
                actions={d.valueBasis.startsWith('Demo value') ? <Pill tone="neutral">Demo value</Pill> : undefined}
              />
              <FieldInput
                label="Value per day"
                kind="usd"
                value={d.valuePerDay}
                readOnly={!canEditValue}
                onSave={(v) =>
                  void run(() => updateDecisionValue(d.id, Number(v)), {
                    onSuccess: () => toast({ tone: 'success', title: `${d.key} value per day updated`, body: 'Deferred value and the brief now use it.' }),
                  })
                }
              />
              <p className="mt-2 text-[11.5px] leading-snug text-slate-500">{d.valueBasis.replace(/^Demo value — /, '')}</p>
              <p className="mt-2 text-[11px] leading-snug text-slate-400">
                {d.stalledByRule
                  ? `Counts as deferred value while the decision is stalled (${d.daysSinceUpdate} days without an update).`
                  : `Counts as deferred value once the decision goes ${rulesNow().stallThresholdDays} days without an update.`}
                {canEditValue ? '' : ' Only the CFO role can change it.'}
              </p>
            </Card>

            <Card>
              <CardHeader label="Change log" title={d.changeLog.length ? `${d.changeLog.length} changes after approval` : 'Unchanged since approval'} />
              {d.changeLog.length === 0 ? (
                <p className="text-xs text-slate-500">The decision text and parameters match what was approved.</p>
              ) : (
                <ul className="space-y-3">
                  {d.changeLog.map((c, i) => (
                    <li key={i}>
                      <p className="text-[11px] text-slate-500">
                        <span className="font-medium text-slate-700">{c.field}</span> · {personName(c.by)} · {shortDate(c.date)}
                      </p>
                      <div className="mt-1 overflow-hidden rounded-lg border border-slate-200 font-mono text-[11.5px]">
                        <p className="bg-rose-50 px-2.5 py-1.5 text-rose-700 line-through decoration-rose-300">− {c.before}</p>
                        <p className="bg-emerald-50 px-2.5 py-1.5 text-emerald-800">+ {c.after}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <CardHeader label="Drives" title="Linked work and outcomes" />
              <ul className="space-y-1.5 text-[12.5px]">
                {epics.map((e) => (
                  <li key={e.id}>
                    <Link to={`/dashboards/mission-control?focus=${e.id}`} className="text-slate-700 hover:text-emerald-700">
                      <span className="mr-1 font-mono text-[11px] text-slate-400">{e.key}</span>
                      {e.title}
                    </Link>
                  </li>
                ))}
                {milestone && (
                  <li className="text-slate-600">
                    Milestone: {milestone.title} · <span className="font-mono text-[11px]">{shortDate(milestone.dueDate)}</span>
                  </li>
                )}
              </ul>
              {aiLinks.length > 0 && (
                <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                  {aiLinks.map((r) => (
                    <div key={r.id} className="rounded-lg border border-dashed border-emerald-200 bg-emerald-50/40 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] text-slate-700">
                          {r.label} → <strong className="font-medium">{describeNode(r.to)?.label}</strong>
                        </span>
                        {r.confirmed ? <Pill tone="healthy">Accepted</Pill> : <AiTag />}
                      </div>
                      {!r.confirmed && canReview && (
                        <div className="mt-2 flex gap-1.5">
                          <Button
                            size="xs"
                            variant="subtle"
                            onClick={() => run(() => acceptRelationship(r.id), { onSuccess: () => toast({ tone: 'success', title: 'Link accepted' }) })}
                          >
                            Accept
                          </Button>
                          <Button
                            size="xs"
                            variant="ghost"
                            onClick={() => run(() => rejectRelationship(r.id), { onSuccess: () => toast({ tone: 'info', title: 'Link rejected' }) })}
                          >
                            Reject
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <IllustrativeNote />
          </div>
        </div>
      </div>
      <JiraApproveModal open={Boolean(draft)} onClose={() => setDraft(null)} draft={draft} context={`${d.key} ${d.title}`} />
    </PageFrame>
  )
}

function BackLink() {
  return (
    <Link to="/dashboards/decisions" className="mb-3 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
      <ArrowLeft size={13} /> All decisions
    </Link>
  )
}

function TimelineItem({ e }: { e: DecisionTimelineEvent }) {
  const I = EVENT_ICON[e.kind]
  const body = (
    <span className="text-[12.5px] text-slate-700">
      {e.label}
      {e.status && (
        <Pill tone={e.status === 'blocked' ? 'critical' : e.status === 'done' ? 'healthy' : 'neutral'} className="ml-2">
          {ISSUE_STATUS_LABEL[e.status]}
        </Pill>
      )}
    </span>
  )
  return (
    <li className="relative">
      <span className={`absolute top-0 -left-[31px] flex h-5 w-5 items-center justify-center rounded-full ring-4 ring-surface ${I.cls}`}>
        <I.icon size={11} />
      </span>
      <p className="font-mono text-[10.5px] text-slate-400">{shortDate(e.date)}</p>
      {e.href ? (
        <Link to={e.href} className="hover:underline">
          {body}
        </Link>
      ) : (
        body
      )}
    </li>
  )
}
