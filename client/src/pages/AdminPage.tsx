import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BookOpen, Bot, Check, CheckCircle2, Database, Flag, Network, Pencil, RefreshCw, Sparkles, Ticket, Users, X, XCircle } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { PageFrame, PageHeader } from '../components/shell/PageFrame'
import {
  AiTag,
  Avatar,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  IllustrativeNote,
  Modal,
  Pill,
  Segmented,
  SkeletonCard,
  Toggle,
  useToast,
} from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import {
  NOW_ISO,
  acceptRelationship,
  describeNode,
  editRelationship,
  getDataSources,
  getFinancialProfiles,
  getPerson,
  getRelationships,
  getRules,
  personName,
  rejectRelationship,
  updateRules,
} from '../services'
import type { Relationship, Rules } from '../data/types'
import { PERMISSIONS, PERSONAS, PERSONA_ORDER } from '../state/personas'
import { num, relativeTime, shortDate, usd } from '../lib/format'
import { useAppState } from '../state/AppState'
import { useCan, usePlatform } from '../forge/Platform'
import { useWrite } from '../hooks/useWrite'
import { AccessPanel, ConnectionsTab } from './admin/ForgeAdmin'

type Tab = 'sources' | 'connections' | 'relationships' | 'financials' | 'rules' | 'personas'

export function AdminPage() {
  const platform = usePlatform()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) ?? 'sources'
  const rels = useAsync(getRelationships, [])
  const pending = (rels.data ?? []).filter((r) => r.source === 'ai-inferred' && !r.confirmed && !r.rejected).length
  return (
    <PageFrame panel={false}>
      <div className="mx-auto max-w-[1200px] p-6">
        <PageHeader
          label="Admin"
          title="Workspace settings"
          description="Connections, AI relationship review, business inputs, rules and persona permissions."
          actions={
            <Segmented<Tab>
              label="Admin section"
              value={tab}
              onChange={(t) => setParams({ tab: t }, { replace: true })}
              options={[
                { value: 'sources', label: 'Data sources' },
                ...(platform.forge ? [{ value: 'connections' as const, label: 'Connections' }] : []),
                { value: 'relationships', label: 'Relationship review', count: pending },
                { value: 'financials', label: 'Financial inputs' },
                { value: 'rules', label: 'Rules & thresholds' },
                { value: 'personas', label: 'Personas & permissions' },
              ]}
            />
          }
        />
        {tab === 'sources' && <SourcesTab />}
        {tab === 'connections' && platform.forge && <ConnectionsTab />}
        {tab === 'relationships' && <RelationshipsTab />}
        {tab === 'financials' && <FinancialsTab />}
        {tab === 'rules' && <RulesTab />}
        {tab === 'personas' && <PersonasTab />}
      </div>
    </PageFrame>
  )
}

const SOURCE_ICON: Record<string, LucideIcon> = {
  jira: Ticket,
  confluence: BookOpen,
  goals: Flag,
  'atlassian-goals': Flag,
  teams: Users,
  graph: Network,
  'teamwork-graph': Network,
  rovo: Bot,
  storage: Database,
}

function SourcesTab() {
  const { data, loading, error, reload } = useAsync(getDataSources, [])
  const toast = useToast()
  const platform = usePlatform()
  const run = useWrite()
  const [syncing, setSyncing] = useState(false)
  const sync = async (name: string) => {
    if (!platform.forge) {
      toast({ tone: 'info', title: `${name} sync queued`, body: 'Demo mode: data is mocked.' })
      return
    }
    setSyncing(true)
    await run(() => platform.refresh(true), {
      failureTitle: 'Sync failed',
      onSuccess: () => {
        reload()
        toast({ tone: 'success', title: 'Workspace refreshed', body: 'Pulled fresh data from Jira and Confluence.' })
      },
    })
    setSyncing(false)
  }
  if (loading && !data) return <Grid>{Array.from({ length: 6 }, (_, i) => <SkeletonCard key={i} lines={4} />)}</Grid>
  if (error || !data) return <ErrorState error={error} onRetry={reload} />
  return (
    <>
      <Grid>
        {data.map((s) => {
          const Icon = SOURCE_ICON[s.id] ?? Database
          return (
            <Card key={s.id} className="flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <span className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-500">
                    <Icon size={17} strokeWidth={1.75} />
                  </span>
                  <span>
                    <span className="block text-[14px] font-semibold text-slate-900">{s.name}</span>
                    <span className="block text-[11px] text-slate-500">{s.description}</span>
                  </span>
                </span>
              </div>
              <div className="mt-3 flex items-center gap-2">
                {s.status === 'connected' && (
                  <Pill tone="healthy" icon={<CheckCircle2 size={10} />}>
                    Connected
                  </Pill>
                )}
                {s.status === 'syncing' && (
                  <Pill tone="info" icon={<RefreshCw size={10} className="animate-spin" />}>
                    Syncing
                  </Pill>
                )}
                {s.status === 'error' && (
                  <Pill tone="critical" icon={<XCircle size={10} />}>
                    Error
                  </Pill>
                )}
                {s.status === 'planned' && <Pill tone="minor">Planned</Pill>}
                {s.lastSync && (
                  <span className="text-[11px] text-slate-500">
                    {platform.forge ? `updated ${shortDate(s.lastSync)}` : `last sync ${relativeTime(s.lastSync, NOW_ISO)}`}
                  </span>
                )}
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg bg-slate-50 px-2.5 py-2">
                  <dt className="text-slate-500">Items synced</dt>
                  <dd className="font-mono text-[13px] text-slate-800">{num(s.itemsSynced)}</dd>
                </div>
                <div className="rounded-lg bg-slate-50 px-2.5 py-2">
                  <dt className="text-slate-500">Scopes</dt>
                  <dd className="font-mono text-[13px] text-slate-800">{s.scopes.length}</dd>
                </div>
              </dl>
              <div className="mt-3 flex flex-wrap gap-1">
                {s.scopes.map((sc) => (
                  <code key={sc} className="rounded-md border border-slate-200 bg-surface px-1.5 py-0.5 font-mono text-[10.5px] text-slate-600">
                    {sc}
                  </code>
                ))}
              </div>
              {s.status !== 'planned' && (
                <div className="mt-auto pt-3">
                  <Button size="xs" icon={<RefreshCw size={11} className={syncing ? 'animate-spin' : ''} />} disabled={syncing} onClick={() => sync(s.name)}>
                    {syncing ? 'Syncing…' : 'Sync now'}
                  </Button>
                </div>
              )}
            </Card>
          )
        })}
      </Grid>
      <p className="mt-3 text-[11px] text-slate-400">
        {platform.forge
          ? 'Scopes are those this app requests in its Forge manifest. Reads run as you, so you only see what you can see in Jira and Confluence.'
          : 'Scopes as declared in the Forge manifest (demo). No external calls are made by this build.'}
      </p>
    </>
  )
}

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{children}</div>
}

function RelationshipsTab() {
  const { data, loading, error, reload } = useAsync(getRelationships, [])
  const [filter, setFilter] = useState<'pending' | 'accepted' | 'rejected'>('pending')
  const [editing, setEditing] = useState<Relationship | null>(null)
  const toast = useToast()
  const run = useWrite()
  const canReview = useCan('relationships.review')
  if (loading && !data) return <SkeletonCard lines={8} />
  if (error || !data) return <ErrorState error={error} onRetry={reload} />
  const ai = data.filter((r) => r.source === 'ai-inferred')
  const list = ai.filter((r) => (filter === 'pending' ? !r.confirmed && !r.rejected : filter === 'accepted' ? r.confirmed : r.rejected))
  const counts = {
    pending: ai.filter((r) => !r.confirmed && !r.rejected).length,
    accepted: ai.filter((r) => r.confirmed).length,
    rejected: ai.filter((r) => r.rejected).length,
  }
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Segmented
          size="xs"
          label="Review status"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'pending', label: 'Needs review', count: counts.pending },
            { value: 'accepted', label: 'Accepted', count: counts.accepted },
            { value: 'rejected', label: 'Rejected', count: counts.rejected },
          ]}
        />
        <p className="text-[11.5px] text-slate-500">
          AI suggests links between work it finds related. Only accepted links count as confirmed; rejected links never affect simulations.
        </p>
      </div>
      {list.length === 0 ? (
        <EmptyState icon={<Sparkles size={18} />} title={filter === 'pending' ? 'Queue is clear' : 'Nothing here'} body="New AI suggestions appear here for review." />
      ) : (
        <div className="space-y-3">
          {list.map((r) => {
            const from = describeNode(r.from)
            const to = describeNode(r.to)
            return (
              <Card key={r.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
                      <Link to={from?.href ?? '#'} className="font-semibold text-slate-900 hover:text-emerald-700">
                        {from?.ref && <span className="mr-1 font-mono text-[11px] text-slate-400">{from.ref}</span>}
                        {from?.label}
                      </Link>
                      <span className="rounded-full border border-dashed border-emerald-300 bg-surface px-2 py-0.5 text-[11px] text-slate-600">{r.label} →</span>
                      <Link to={to?.href ?? '#'} className="font-semibold text-slate-900 hover:text-emerald-700">
                        {to?.ref && <span className="mr-1 font-mono text-[11px] text-slate-400">{to.ref}</span>}
                        {to?.label}
                      </Link>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      {r.confirmed ? <Pill tone="healthy">Accepted</Pill> : r.rejected ? <Pill tone="minor">Rejected</Pill> : <AiTag />}
                      <span className="font-mono text-[11px] text-slate-500">confidence {Math.round((r.confidence ?? 0) * 100)}%</span>
                      <span className="text-[11px] text-slate-400 capitalize">kind: {r.kind}</span>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    {!canReview ? (
                      <span className="text-[11px] text-slate-400">CTO or PMO can review</span>
                    ) : null}
                    {canReview && !r.confirmed && (
                      <Button
                        size="sm"
                        variant="primary"
                        icon={<Check size={12} />}
                        onClick={() =>
                          run(() => acceptRelationship(r.id), {
                            onSuccess: () => toast({ tone: 'success', title: 'Link accepted', body: `${from?.label} → ${to?.label}` }),
                          })
                        }
                      >
                        Accept
                      </Button>
                    )}
                    {canReview && !r.rejected && (
                      <Button
                        size="sm"
                        variant="danger"
                        icon={<X size={12} />}
                        onClick={() =>
                          run(() => rejectRelationship(r.id), {
                            onSuccess: () => toast({ tone: 'info', title: 'Link rejected', body: `${from?.label} → ${to?.label}` }),
                          })
                        }
                      >
                        Reject
                      </Button>
                    )}
                    {canReview && (
                      <Button size="sm" icon={<Pencil size={12} />} onClick={() => setEditing(r)}>
                        Edit
                      </Button>
                    )}
                  </div>
                </div>
                {r.evidence && (
                  <ul className="mt-3 space-y-1.5">
                    {r.evidence.map((e, i) => (
                      <li key={i} className="rounded-lg border-l-2 border-emerald-300 bg-slate-50 px-3 py-2 text-[12px]">
                        <p className="text-[10.5px] font-medium text-slate-500">{e.source}</p>
                        <p className="mt-0.5 text-slate-700">{e.snippet}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )
          })}
        </div>
      )}
      <EditRelationshipModal rel={editing} onClose={() => setEditing(null)} />
    </>
  )
}

function EditRelationshipModal({ rel, onClose }: { rel: Relationship | null; onClose: () => void }) {
  const [label, setLabel] = useState('')
  const [kind, setKind] = useState<Relationship['kind']>('depends')
  const toast = useToast()
  const run = useWrite()
  const [lastId, setLastId] = useState<string | null>(null)
  if (rel && rel.id !== lastId) {
    setLastId(rel.id)
    setLabel(rel.label)
    setKind(rel.kind)
  }
  return (
    <Modal
      open={Boolean(rel)}
      onClose={onClose}
      title="Edit relationship"
      icon={<Pencil size={16} />}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={() => {
              if (!rel) return
              void run(() => editRelationship(rel.id, { label: label.trim() || rel.label, kind }), {
                onSuccess: () => {
                  toast({ tone: 'success', title: 'Relationship saved and confirmed' })
                  onClose()
                },
              })
            }}
          >
            Save & confirm
          </Button>
        </>
      }
    >
      {rel && (
        <div className="space-y-3 text-[12.5px]">
          <p className="text-slate-500">
            {describeNode(rel.from)?.label} → {describeNode(rel.to)?.label}
          </p>
          <label className="block">
            <span className="text-[11px] text-slate-500">Label</span>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 outline-none focus:border-emerald-300"
            />
          </label>
          <label className="block">
            <span className="text-[11px] text-slate-500">Kind</span>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as Relationship['kind'])}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-surface px-2.5 py-1.5 outline-none focus:border-emerald-300"
            >
              {(['drives', 'blocks', 'depends', 'delivers', 'contributes'] as const).map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <p className="text-[11px] text-slate-400">Saving marks the link as confirmed by a human.</p>
        </div>
      )}
    </Modal>
  )
}

function FinancialsTab() {
  const { data, loading, error, reload } = useAsync(getFinancialProfiles, [])
  if (loading && !data) return <SkeletonCard lines={8} />
  if (error || !data) return <ErrorState error={error} onRetry={reload} />
  return (
    <div className="space-y-4">
      <Card padded={false} className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-[12.5px]">
          <thead>
            <tr className="border-b border-slate-100 text-[11px] text-slate-500">
              <th className="px-4 py-2.5 font-medium">Value line</th>
              <th className="px-3 py-2.5 font-medium">Applies to</th>
              <th className="px-3 py-2.5 font-medium">Model</th>
              <th className="px-3 py-2.5 text-right font-medium">Annual revenue</th>
              <th className="px-3 py-2.5 text-right font-medium">Daily cost</th>
              <th className="px-3 py-2.5 text-right font-medium">Margin / uplift</th>
              <th className="px-3 py-2.5 text-right font-medium">Target savings</th>
              <th className="px-3 py-2.5 font-medium">Benefit start</th>
              <th className="px-4 py-2.5 font-medium">Owner</th>
            </tr>
          </thead>
          <tbody>
            {data.map((p) => {
              const owner = getPerson(p.ownerId)
              return (
                <tr key={p.id} className="border-b border-slate-100 last:border-0">
                  <td className="px-4 py-2.5 font-medium text-slate-800">{p.name}</td>
                  <td className="px-3 py-2.5 text-slate-600">{describeNode(p.entityId)?.label}</td>
                  <td className="px-3 py-2.5 capitalize text-slate-600">{p.model}</td>
                  <td className="px-3 py-2.5 text-right font-mono">{p.expectedAnnualRevenue ? usd(p.expectedAnnualRevenue) : '—'}</td>
                  <td className="px-3 py-2.5 text-right font-mono">{p.dailyCost ? usd(p.dailyCost) : '—'}</td>
                  <td className="px-3 py-2.5 text-right font-mono">{p.model === 'revenue' ? `${p.marginPct}%` : p.model === 'benefit' ? `${p.upliftPct}%` : '—'}</td>
                  <td className="px-3 py-2.5 text-right font-mono">{p.targetSavings ? usd(p.targetSavings) : '—'}</td>
                  <td className="px-3 py-2.5 font-mono text-[11.5px]">{shortDate(p.benefitStartDate)}</td>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-1.5">
                      <Avatar initials={owner?.initials} teamId={owner?.teamId} size={18} title={owner?.name} />
                      {owner?.name}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Card>
      <div className="flex items-center justify-between">
        <p className="text-[11.5px] text-slate-500">
          Edit inputs in{' '}
          <Link to="/dashboards/impact-chain" className="text-emerald-600 hover:underline">
            ImpactChain
          </Link>
          . Every change is audited below.
        </p>
        <IllustrativeNote />
      </div>
      <Card>
        <CardHeader label="Audit trail" title="Changes to business inputs" />
        <ul className="divide-y divide-slate-100">
          {data
            .flatMap((p) => p.audit.map((a) => ({ ...a, profile: p.name })))
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((a, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2 py-2 text-[12.5px]">
                <span className="w-20 font-mono text-[11px] text-slate-400">{shortDate(a.date)}</span>
                <span className="font-medium text-slate-800">{personName(a.by)}</span>
                <span className="text-slate-500">changed {a.field} on</span>
                <span className="text-slate-700">{a.profile}</span>
                <span className="ml-auto font-mono text-[11.5px]">
                  <span className="text-rose-500 line-through">{a.before}</span> → <span className="text-emerald-700">{a.after}</span>
                </span>
              </li>
            ))}
        </ul>
      </Card>
    </div>
  )
}

function RulesTab() {
  const { data, loading, error, reload } = useAsync(getRules, [])
  const toast = useToast()
  const run = useWrite()
  const canEdit = useCan('rules.edit')
  if (loading && !data) return <SkeletonCard lines={6} />
  if (error || !data) return <ErrorState error={error} onRetry={reload} />
  const save = (patch: Partial<Rules>, msg: string) => {
    if (!canEdit) return
    void run(() => updateRules(patch), { onSuccess: () => toast({ tone: 'success', title: 'Rule updated', body: msg }) })
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {!canEdit && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800 lg:col-span-2">
          Only the PMO role can change rules and thresholds. You can see them here.
        </p>
      )}
      <Card>
        <CardHeader label="Thresholds" title="When something is flagged" />
        <NumberRule
          label="Stall threshold"
          suffix="days without owner update"
          value={data.stallThresholdDays}
          min={1}
          max={60}
          disabled={!canEdit}
          onSave={(v) => save({ stallThresholdDays: v }, `Decisions stall after ${v} days. Deferred value recalculated.`)}
        />
        <NumberRule
          label="Capacity warning"
          suffix="% of planned capacity"
          value={data.capacityWarningPct}
          min={50}
          max={200}
          disabled={!canEdit}
          onSave={(v) => save({ capacityWarningPct: v }, `Teams above ${v}% are flagged.`)}
        />
        <div className="mt-4">
          <p className="text-xs font-medium text-slate-700">Critical-path definition</p>
          <div className="mt-2">
            <Segmented
              size="xs"
              label="Critical path definition"
              value={data.criticalPathDefinition}
              onChange={(v) => save({ criticalPathDefinition: v }, v === 'zero-slack' ? 'Zero-slack chains to a goal milestone.' : 'Any epic with a blocked ticket.')}
              options={[
                { value: 'zero-slack', label: 'Zero-slack path to a goal' },
                { value: 'any-blocker', label: 'Any blocked epic' },
              ]}
            />
          </div>
        </div>
      </Card>
      <Card>
        <CardHeader label="Simulation & notifications" title="Behaviour" />
        <div className="space-y-4">
          <Toggle
            checked={data.includeAiInferredInSimulation}
            onChange={(v) => save({ includeAiInferredInSimulation: v }, v ? 'AI-inferred links included by default.' : 'Only confirmed links by default.')}
            label="Include AI-inferred links in simulations by default"
            description="Users can still toggle this per simulation."
            disabled={!canEdit}
          />
          {/* Nothing sends these yet: a setting that saves values nobody reads is worse than an honestly disabled one. */}
          <Toggle checked={data.notifyOnStall} onChange={() => {}} disabled label="Notify decision owners when a decision stalls" description="Coming soon — notifications aren’t sent yet." />
          <Toggle checked={data.notifyOnCriticalBlock} onChange={() => {}} disabled label="Notify team leads when a critical-path item is blocked" description="Coming soon." />
          <Toggle checked={data.weeklyDigest} onChange={() => {}} disabled label="Send a weekly impact digest to executives" description="Coming soon." />
        </div>
      </Card>
    </div>
  )
}

function NumberRule({
  label,
  suffix,
  value,
  min,
  max,
  onSave,
  disabled = false,
}: {
  label: string
  suffix: string
  value: number
  min: number
  max: number
  onSave: (v: number) => void
  disabled?: boolean
}) {
  const [draft, setDraft] = useState(String(value))
  const dirty = Number(draft) !== value
  return (
    <div className="mt-3 flex items-center gap-3">
      <label className="flex-1 text-xs font-medium text-slate-700">
        {label}
        <span className="mt-1 flex items-center gap-2 font-normal">
          <input
            type="number"
            min={min}
            max={max}
            value={draft}
            disabled={disabled}
            onChange={(e) => setDraft(e.target.value)}
            className="w-20 rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-[12.5px] outline-none focus:border-emerald-300"
          />
          <span className="text-[11.5px] text-slate-500">{suffix}</span>
        </span>
      </label>
      <Button size="sm" variant={dirty ? 'primary' : 'secondary'} disabled={disabled || !dirty || Number(draft) < min || Number(draft) > max} onClick={() => onSave(Number(draft))}>
        Save
      </Button>
    </div>
  )
}

function PersonasTab() {
  const { persona, setPersona } = useAppState()
  const platform = usePlatform()
  return (
    <div className="space-y-4">
      {platform.forge && <AccessPanel />}
      <div className="grid gap-3 md:grid-cols-5">
        {PERSONA_ORDER.map((p) => {
          const c = PERSONAS[p]
          const person = getPerson(c.personId)
          return (
            <Card key={p} selected={p === persona} className="flex flex-col">
              <div className="flex items-center gap-2">
                <Avatar initials={person?.initials} teamId={person?.teamId} size={26} title={person?.name} />
                <div>
                  <p className="text-[13px] font-semibold text-slate-900">{c.label}</p>
                  <p className="text-[10.5px] text-slate-500">{person?.name}</p>
                </div>
              </div>
              <p className="mt-2 text-[11.5px] text-slate-600">{c.emphasis}</p>
              <p className="mt-1 font-mono text-[10px] text-slate-400">Home: {c.homeOrder.join(' → ')}</p>
              <div className="mt-auto pt-3">
                <Button size="xs" variant={p === persona ? 'subtle' : 'secondary'} onClick={() => setPersona(p)} disabled={p === persona}>
                  {p === persona ? 'Current view' : 'View as'}
                </Button>
              </div>
            </Card>
          )
        })}
      </div>
      <Card padded={false} className="overflow-x-auto">
        <table className="w-full min-w-[700px] text-left text-[12.5px]">
          <thead>
            <tr className="border-b border-slate-100 text-[11px] text-slate-500">
              <th className="px-4 py-2.5 font-medium">Capability</th>
              {PERSONA_ORDER.map((p) => (
                <th key={p} className="px-3 py-2.5 text-center font-medium">
                  {PERSONAS[p].label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERMISSIONS.map((row) => (
              <tr key={row.capability} className="border-b border-slate-100 last:border-0">
                <td className="px-4 py-2.5 text-slate-700">{row.capability}</td>
                {PERSONA_ORDER.map((p) => (
                  <td key={p} className="px-3 py-2.5 text-center">
                    {row.personas.includes(p) ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600">
                        <Check size={13} />
                        <span className="sr-only">Allowed</span>
                      </span>
                    ) : (
                      <span className="text-slate-300">
                        —<span className="sr-only">Not allowed</span>
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="text-[11.5px] text-slate-500">
        Personas change emphasis and ordering, never the underlying data.{' '}
        {platform.forge
          ? 'This matrix is enforced by the server against your assigned role, shown above.'
          : 'Permissions are illustrative for the demo.'}
      </p>
    </div>
  )
}
