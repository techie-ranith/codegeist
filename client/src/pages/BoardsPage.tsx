import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Filter, Sparkles, X } from 'lucide-react'
import { PageFrame, PageHeader, RightPanel } from '../components/shell/PageFrame'
import { Avatar, Card, EmptyState, ErrorState, IllustrativeNote, Money, Pill, Segmented, SkeletonCard, Toggle } from '../components/ui'
import { TicketCard, daysTone } from '../components/boards/TicketCard'
import { TicketDrawer } from '../components/boards/TicketDrawer'
import { Timeline } from '../components/boards/Timeline'
import { useAsync } from '../hooks/useAsync'
import { getIssues, listTeams, type IssueView } from '../services'
import { INITIATIVES } from '../data/org'
import { ISSUE_STATUS_LABEL } from '../data/issues'
import type { IssueStatus } from '../data/types'
import { useAppState } from '../state/AppState'
import { shortDate } from '../lib/format'

type View = 'kanban' | 'list' | 'timeline'
const COLUMNS: IssueStatus[] = ['todo', 'in_progress', 'blocked', 'done']

export function BoardsPage() {
  const [params, setParams] = useSearchParams()
  const { personaConfig } = useAppState()
  const { data, loading, error, reload } = useAsync(getIssues, [])

  const view = (params.get('view') as View) ?? 'kanban'
  const team = params.get('team') ?? (personaConfig.teamId && !params.has('team') ? personaConfig.teamId : 'all')
  const initiative = params.get('initiative') ?? 'all'
  const status = params.get('status') ?? 'all'
  const onlyBlocked = params.get('blocked') === '1'
  const onlyCritical = params.get('critical') === '1'
  const onlyAi = params.get('ai') === '1'
  const openKey = params.get('issue')

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === 'all' || v === '0') next.delete(k)
      else next.set(k, v)
    }
    if (patch.team === 'all') next.set('team', 'all')
    setParams(next, { replace: true })
  }

  const filtered = useMemo(
    () =>
      (data ?? []).filter(
        (i) =>
          (team === 'all' || i.teamId === team) &&
          (initiative === 'all' || i.initiative.id === initiative) &&
          (status === 'all' || i.status === status) &&
          (!onlyBlocked || i.status === 'blocked') &&
          (!onlyCritical || i.critical) &&
          (!onlyAi || i.aiFlagged),
      ),
    [data, team, initiative, status, onlyBlocked, onlyCritical, onlyAi],
  )

  const activeFilters = [team !== 'all', initiative !== 'all', status !== 'all', onlyBlocked, onlyCritical, onlyAi].filter(Boolean).length
  const blockedCount = filtered.filter((i) => i.status === 'blocked').length

  return (
    <PageFrame panel={<RightPanel selectedNodeId="jira" />}>
      <div className="mx-auto max-w-[1280px] p-6">
        <PageHeader
          label="Boards"
          title="Execution view of Jira work"
          description={
            <>
              {filtered.length} tickets · {blockedCount} blocked
              {personaConfig.teamId && team === personaConfig.teamId && (
                <Pill tone="healthy" className="ml-2">
                  Showing your team
                </Pill>
              )}
            </>
          }
          actions={
            <Segmented<View>
              label="Board view"
              value={view}
              onChange={(v) => set({ view: v === 'kanban' ? null : v })}
              options={[
                { value: 'kanban', label: 'Kanban' },
                { value: 'list', label: 'List' },
                { value: 'timeline', label: 'Timeline' },
              ]}
            />
          }
        />

        <Card padded={false} className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <Filter size={12} /> Filters
          </span>
          <Select label="Initiative" value={initiative} onChange={(v) => set({ initiative: v })} options={[['all', 'All initiatives'], ...INITIATIVES.map((i) => [i.id, i.title] as [string, string])]} />
          <Select label="Team" value={team} onChange={(v) => set({ team: v })} options={[['all', 'All teams'], ...listTeams().map((t) => [t.id, t.name] as [string, string])]} />
          <Select label="Status" value={status} onChange={(v) => set({ status: v })} options={[['all', 'All statuses'], ...COLUMNS.map((s) => [s, ISSUE_STATUS_LABEL[s]] as [string, string])]} />
          <Toggle checked={onlyBlocked} onChange={(v) => set({ blocked: v ? '1' : null })} label="Only blocked" />
          <Toggle checked={onlyCritical} onChange={(v) => set({ critical: v ? '1' : null })} label="Only critical path" />
          <Toggle checked={onlyAi} onChange={(v) => set({ ai: v ? '1' : null })} label="AI-flagged" />
          {activeFilters > 0 && (
            <button
              type="button"
              onClick={() => setParams(new URLSearchParams(openKey ? { issue: openKey, team: 'all' } : { team: 'all' }), { replace: true })}
              className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
            >
              <X size={11} /> Clear {activeFilters}
            </button>
          )}
        </Card>

        {loading && !data ? (
          <div className="grid grid-cols-4 gap-3">
            {COLUMNS.map((c) => (
              <SkeletonCard key={c} lines={6} />
            ))}
          </div>
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : filtered.length === 0 ? (
          <EmptyState title="No tickets match these filters" body="Try clearing a filter or switching team." />
        ) : view === 'kanban' ? (
          <div className="grid grid-cols-4 gap-3">
            {COLUMNS.map((col) => {
              const list = filtered.filter((i) => i.status === col).sort((a, b) => Number(b.critical) - Number(a.critical) || b.daysInStatus - a.daysInStatus)
              return (
                <section key={col} aria-label={ISSUE_STATUS_LABEL[col]} className="min-w-0 rounded-xl bg-slate-100/70 p-2">
                  <h2 className="mb-2 flex items-center justify-between px-1.5 pt-1 text-[12px] font-semibold text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <span className={`h-2 w-2 rounded-full ${col === 'blocked' ? 'bg-rose-400' : col === 'done' ? 'bg-emerald-400' : col === 'in_progress' ? 'bg-blue-400' : 'bg-slate-300'}`} />
                      {ISSUE_STATUS_LABEL[col]}
                    </span>
                    <span className="font-mono text-[11px] font-normal text-slate-400">{list.length}</span>
                  </h2>
                  <div className="space-y-2">
                    {list.map((i) => (
                      <TicketCard key={i.key} issue={i} onOpen={(k) => set({ issue: k })} />
                    ))}
                    {list.length === 0 && <p className="px-2 py-6 text-center text-[11px] text-slate-400">Empty</p>}
                  </div>
                </section>
              )
            })}
          </div>
        ) : view === 'list' ? (
          <IssueTable issues={filtered} onOpen={(k) => set({ issue: k })} />
        ) : (
          <Timeline issues={filtered} onOpen={(k) => set({ issue: k })} />
        )}
        <IllustrativeNote className="mt-3" />
      </div>
      <TicketDrawer issueKey={openKey} onClose={() => set({ issue: null })} />
    </PageFrame>
  )
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-lg border border-slate-200 bg-surface px-2 py-1 text-xs text-slate-700 outline-none focus:border-emerald-300"
        aria-label={label}
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  )
}

function IssueTable({ issues, onOpen }: { issues: IssueView[]; onOpen: (k: string) => void }) {
  return (
    <Card padded={false} className="overflow-x-auto">
      <table className="w-full min-w-[980px] text-left text-[12.5px]">
        <thead>
          <tr className="border-b border-slate-100 text-[11px] text-slate-500">
            <th className="px-4 py-2.5 font-medium">Key</th>
            <th className="px-3 py-2.5 font-medium">Title</th>
            <th className="px-3 py-2.5 font-medium">Status</th>
            <th className="px-3 py-2.5 font-medium">Assignee</th>
            <th className="px-3 py-2.5 font-medium">Epic</th>
            <th className="px-3 py-2.5 font-medium">Due</th>
            <th className="px-3 py-2.5 text-right font-medium">In status</th>
            <th className="px-3 py-2.5 font-medium">Decision</th>
            <th className="px-4 py-2.5 text-right font-medium">$ / day</th>
          </tr>
        </thead>
        <tbody>
          {issues.map((i) => (
            <tr
              key={i.key}
              className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50"
              onClick={() => onOpen(i.key)}
              onKeyDown={(e) => e.key === 'Enter' && onOpen(i.key)}
              tabIndex={0}
            >
              <td className="px-4 py-2.5 font-mono text-[11px] text-blue-500">{i.key}</td>
              <td className="px-3 py-2.5">
                <span className="inline-flex items-center gap-1.5 text-slate-800">
                  {i.title}
                  {i.aiFlagged && <Sparkles size={11} className="text-emerald-500" aria-label="AI-flagged" />}
                  {i.critical && i.status !== 'done' && <Pill tone="critical">Critical</Pill>}
                </span>
              </td>
              <td className="px-3 py-2.5">
                <Pill tone={i.status === 'blocked' ? 'critical' : i.status === 'done' ? 'healthy' : 'neutral'}>{ISSUE_STATUS_LABEL[i.status]}</Pill>
              </td>
              <td className="px-3 py-2.5">
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <Avatar initials={i.assignee?.initials} teamId={i.assignee?.teamId} size={18} title={i.assignee?.name ?? 'Unassigned'} />
                  {i.assignee?.name ?? <span className="text-rose-500">Unassigned</span>}
                </span>
              </td>
              <td className="px-3 py-2.5 text-slate-600">{i.epic.title}</td>
              <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">{shortDate(i.dueDate)}</td>
              <td className={`px-3 py-2.5 text-right font-mono text-[11px] ${daysTone(i.daysInStatus)}`}>{i.daysInStatus}d</td>
              <td className="px-3 py-2.5">{i.decision ? <Pill tone="violet">{i.decision.key}</Pill> : <span className="text-slate-300">—</span>}</td>
              <td className="px-4 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                {i.status !== 'done' && i.perDay.totals.total > 0 ? (
                  <Money value={i.perDay.totals.total} calculations={i.perDay.calculations} short size="sm" />
                ) : (
                  <span className="text-slate-300">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}
