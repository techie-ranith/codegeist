import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, BookOpen, Play, Ticket } from 'lucide-react'
import { PageFrame, PageHeader } from '../../components/shell/PageFrame'
import {
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  List,
  Money,
  PageSkeleton,
  Pill,
  useToast } from '../../components/ui'
import { JiraApproveModal } from '../../components/shared/JiraApproveModal'
import { useAsync } from '../../hooks/useAsync'
import {
  getDecision,
  personName,
  updateDecisionValue,
  type JiraDraft } from '../../services'
import { DECISION_STATUS, needsValue } from './DecisionsPage'
import { IssueRow } from '../../components/shared/IssueRow'
import { shortDate } from '../../lib/format'
import { ExternalLink } from '../../components/shared/ExternalLink'
import { useCan } from '../../forge/Platform'
import { useWrite } from '../../hooks/useWrite'
import { FieldInput } from '../../components/shared/FieldInput'

export function DecisionDetailPage() {
  const { id = '' } = useParams()
  const { data, loading, error, reload } = useAsync(() => getDecision(id), [id])
  const [draft, setDraft] = useState<JiraDraft | null>(null)
  const toast = useToast()
  const run = useWrite()
  const canEditValue = useCan('financials.edit')

  if (loading && !data) {
    return (
      <PageFrame>
        <div className="mx-auto max-w-[1100px] p-6">
          <PageSkeleton cards={2} label="Loading decision" />
        </div>
      </PageFrame>
    )
  }
  if (error || !data) {
    return (
      <PageFrame>
        <div className="mx-auto max-w-[1100px] p-6">
          <BackLink />
          <ErrorState error={error} onRetry={reload} title="Decision not found" />
        </div>
      </PageFrame>
    )
  }

  const { decision: d, issues, epics, milestone } = data
  const status = DECISION_STATUS[d.status]
  const project = (issues[0]?.key ?? epics[0]?.key ?? 'SALE-0').split('-')[0]

  return (
    <PageFrame>
      <div className="mx-auto max-w-[820px] p-6">
        <BackLink />
        <PageHeader
          title={d.title}
          description={
            <span className="inline-flex flex-wrap items-center gap-2">
              <Pill tone={status.tone}>{status.label}</Pill>
              <span>
                {d.key} · {d.owner?.name} · approved {shortDate(d.approvedAt)}
                {d.status !== 'on_track' && ` · no update in ${d.daysSinceUpdate} days`}
              </span>
            </span>
          }
          actions={
            <Button to={`/simulator?target=${d.id}&days=${Math.max(7, d.daysSinceUpdate)}`} icon={<Play size={13} />}>
              What if it waits longer?
            </Button>
          }
        />

        <div className="space-y-4">
          {d.escalation && d.status !== 'on_track' && (
            <Card selected>
              <CardHeader title="What to do" />
              <p className="text-[13.5px] leading-relaxed text-slate-700">{d.escalation.recommendation}</p>
              {d.deferred && (
                <p className="mt-2 text-[12.5px] text-slate-500">
                  So far this has held back <Money value={d.deferred.result} calculations={[d.deferred]} size="sm" />.
                </p>
              )}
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
                Approve…
              </Button>
            </Card>
          )}

          <Card>
            <CardHeader
              title="What was decided"
              actions={
                <ExternalLink href={d.confluencePage.url} className="inline-flex items-center gap-1 text-[12px] font-medium text-blue-500 hover:underline">
                  <BookOpen size={12} /> Open in Confluence
                </ExternalLink>
              }
            />
            <p className="text-[13.5px] leading-relaxed text-slate-700">{d.text}</p>
          </Card>

          <Card>
            <CardHeader title="The work" />
            {issues.length === 0 ? (
              <EmptyState
                icon={<Ticket size={18} />}
                title="No Jira work linked yet"
                body="Nothing can move until someone owns the work."
                action={
                  <Button
                    variant="primary"
                    onClick={() =>
                      setDraft({
                        project: epics[0]?.key.split('-')[0] ?? project,
                        issueType: 'Epic',
                        summary: `Implement ${d.key}: ${d.title}`,
                        assigneeId: d.ownerId,
                        links: epics.map((e) => ({ type: 'relates to', key: e.key })),
                        labels: ['impactmesh', 'decision'],
                      })
                    }
                  >
                    Create the work…
                  </Button>
                }
              />
            ) : (
              <List>
                {issues.map((i) => (
                  <IssueRow key={i.key} issue={i} assignee="name" />
                ))}
              </List>
            )}
            {milestone && (
              <p className="mt-3 text-[12.5px] text-slate-500">
                Needed for: <span className="text-slate-700">{milestone.title}</span> on {shortDate(milestone.dueDate)}
              </p>
            )}
          </Card>

          <Card>
            <CardHeader title="What a day of delay is worth" />
            {needsValue(d) && (
              <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800">
                No value set yet, so every cost figure for this decision is $0.{' '}
                {canEditValue ? 'Enter what one day of delay is worth, and how you worked it out.' : 'Someone with the CFO role can set it.'}
              </p>
            )}
            <FieldInput
              label="Value per day"
              kind="usd"
              value={d.valuePerDay}
              readOnly={!canEditValue}
              onSave={(v) =>
                void run(() => updateDecisionValue(d.id, Number(v)), {
                  onSuccess: () => toast({ tone: 'success', title: `${d.key} value per day updated` }),
                })
              }
            />
            {canEditValue ? (
              <BasisInput
                key={d.valueBasis}
                value={d.valueBasis.replace(/^Demo value — /, '')}
                onSave={(basis) =>
                  void run(() => updateDecisionValue(d.id, d.valuePerDay, basis), {
                    onSuccess: () => toast({ tone: 'success', title: `${d.key} basis updated` }),
                  })
                }
              />
            ) : (
              <p className="mt-2 text-[12px] leading-snug text-slate-500">{d.valueBasis.replace(/^Demo value — /, '')}</p>
            )}
          </Card>

          {d.changeLog.length > 0 && (
            <Card>
              <CardHeader title="Changed after approval" />
              <ul className="space-y-3">
                {d.changeLog.map((c, i) => (
                  <li key={i} className="text-[12.5px] text-slate-600">
                    <span className="font-medium text-slate-800">{c.field}</span>: <span className="line-through">{c.before}</span> → {c.after}
                    <span className="block text-[11.5px] text-slate-400">
                      {personName(c.by)} · {shortDate(c.date)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
      <JiraApproveModal open={Boolean(draft)} onClose={() => setDraft(null)} draft={draft} context={`${d.key} ${d.title}`} />
    </PageFrame>
  )
}

/** How the value per day was worked out — the figure is only as credible as this line. */
function BasisInput({ value, onSave }: { value: string; onSave: (basis: string) => void }) {
  const [draft, setDraft] = useState(value)
  const changed = draft.trim() !== value.trim() && draft.trim() !== ''
  return (
    <label className="mt-3 block">
      <span className="text-xs font-medium text-slate-700">How it’s worked out</span>
      <span className="mt-1 flex gap-2">
        <input
          value={draft}
          maxLength={300}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && changed && onSave(draft.trim())}
          placeholder="e.g. Average daily sale-period revenue for the affected checkout, from last year"
          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-[12.5px] outline-none focus:border-emerald-300"
        />
        <Button size="sm" disabled={!changed} onClick={() => onSave(draft.trim())}>
          Save
        </Button>
      </span>
    </label>
  )
}

function BackLink() {
  return (
    <Link to="/dashboards/decisions" className="mb-3 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
      <ArrowLeft size={13} /> All decisions
    </Link>
  )
}
