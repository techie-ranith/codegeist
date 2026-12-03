import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, Play, X } from 'lucide-react'
import { PageFrame, PageHeader, RightPanel } from '../../components/shell/PageFrame'
import {
  AiTag,
  Avatar,
  Button,
  Card,
  EmptyState,
  ErrorState,
  GradePill,
  IconButton,
  IllustrativeNote,
  Money,
  Pill,
  Segmented,
  SectionLabel,
  SkeletonCard,
  Toggle,
  useToast,
} from '../../components/ui'
import { FlowGraph, buildFlow } from '../../components/graph/FlowGraph'
import { useAsync } from '../../hooks/useAsync'
import {
  acceptRelationship,
  describeNode,
  getDependencyGraph,
  getHiddenBlockers,
  getPerson,
  getTeam,
  graphSnapshot,
  personName,
  rejectRelationship,
  simulateNow,
  type EntityRef,
} from '../../services'
import type { GraphEntity, Relationship, TeamId } from '../../data/types'
import { EPICS, INITIATIVES } from '../../data/org'
import { useCan } from '../../forge/Platform'
import { useWrite } from '../../hooks/useWrite'

type GroupBy = 'none' | 'team' | 'initiative'
const SHOWN_TYPES = new Set(['decision', 'team', 'epic', 'initiative'])

/** Epic depth along epic→epic dependencies (longest path), used for row placement. */
function epicDepths(rels: Relationship[]): Map<string, number> {
  const epics = new Set(EPICS.map((e) => e.id))
  const out = new Map<string, string[]>()
  for (const r of rels) if (epics.has(r.from) && epics.has(r.to)) out.set(r.from, [...(out.get(r.from) ?? []), r.to])
  const depth = new Map<string, number>([...epics].map((e) => [e, 0]))
  for (let pass = 0; pass < epics.size; pass++) {
    for (const [from, tos] of out) for (const to of tos) depth.set(to, Math.max(depth.get(to)!, depth.get(from)! + 1))
  }
  return depth
}

function initiativeOf(e: GraphEntity, rels: Relationship[]): string {
  if (e.type === 'initiative') return e.id
  if (e.type === 'epic') return EPICS.find((x) => x.id === e.id)!.initiativeId
  if (e.type === 'team') return INITIATIVES.find((i) => i.teamId === e.teamId)?.id ?? 'i-erp'
  const target = rels.find((r) => r.from === e.id)?.to
  const epic = EPICS.find((x) => x.id === target)
  return epic?.initiativeId ?? (target?.startsWith('i-') ? target : 'other')
}

export function MissionControlPage() {
  const [params, setParams] = useSearchParams()
  const focus = params.get('focus')
  const toast = useToast()
  const run = useWrite()
  const canReview = useCan('relationships.review')
  const graph = useAsync(getDependencyGraph, [])
  const blockers = useAsync(getHiddenBlockers, [])

  const [layout, setLayout] = useState<'hierarchical' | 'force'>('hierarchical')
  const [groupBy, setGroupBy] = useState<GroupBy>('none')
  const [showAi, setShowAi] = useState(true)
  const [criticalOnly, setCriticalOnly] = useState(false)
  const [slip, setSlip] = useState(14)

  const select = (id: string | null) => {
    const next = new URLSearchParams(params)
    if (id) next.set('focus', id)
    else next.delete('focus')
    setParams(next, { replace: true })
  }

  const preview = useMemo(() => (focus ? simulateNow(focus, slip) : null), [focus, slip, graph.data])

  const flow = useMemo(() => {
    if (!graph.data) return null
    const critical = graphSnapshot().critical
    let entities = graph.data.entities.filter((e) => SHOWN_TYPES.has(e.type))
    let rels: Relationship[] = [...graph.data.relationships]
    // Structural epic → initiative edges so projects appear as nodes.
    for (const ep of EPICS) {
      rels.push({ id: `part-${ep.id}`, from: ep.id, to: ep.initiativeId, kind: 'delivers', label: 'part of', source: 'jira', confirmed: true })
    }
    if (!showAi) rels = rels.filter((r) => !(r.source === 'ai-inferred' && !r.confirmed))
    if (criticalOnly) {
      entities = entities.filter((e) => critical.has(e.id) || (e.type === 'team' && e.teamId === 'platform'))
      rels = rels.filter((r) => r.critical || r.kind === 'owns' || r.id.startsWith('part-'))
    }
    const ids = new Set(entities.map((e) => e.id))
    rels = rels.filter((r) => ids.has(r.from) && ids.has(r.to))
    const depths = epicDepths(rels.filter((r) => r.kind !== 'owns'))
    const maxDepth = Math.max(0, ...depths.values())
    const affected = new Map((preview?.affected ?? []).map((a) => [a.id, a]))

    return buildFlow({
      entities,
      relationships: rels,
      direction: 'TB',
      layout,
      colGap: 165,
      rowGap: 150,
      size: 'sm',
      groupOf:
        groupBy === 'none'
          ? undefined
          : groupBy === 'team'
            ? (e) => e.teamId ?? getPerson(e.ownerId)?.teamId ?? 'other'
            : (e) => initiativeOf(e, rels),
      laneLabel: (g) =>
        groupBy === 'team'
          ? `${g === 'other' ? 'Other' : getTeam(g as TeamId)?.name ?? g} team`
          : INITIATIVES.find((i) => i.id === g)?.title ?? 'Other',
      rankOf: (e) =>
        e.type === 'decision' ? 0 : e.type === 'team' ? 1 : e.type === 'epic' ? 2 + (depths.get(e.id) ?? 0) : 3 + maxDepth,
      nodeData: (e) => {
        const a = affected.get(e.id)
        return {
          selected: e.id === focus,
          pulse: e.health === 'attention' && critical.has(e.id) && !preview,
          dimmed: preview ? !a : false,
          lit: a ? (a.depth === 0 ? 'target' : a.delayDays < slip ? 'partial' : 'hit') : undefined,
          delay: a && a.depth > 0 ? a.delayDays : undefined,
          runId: preview ? `${focus}` : undefined,
          litDelay: a ? a.depth * 200 : undefined,
        }
      },
      edgeData: (r) => ({
        dimmed: preview ? !(affected.has(r.from) && affected.has(r.to)) : false,
        highlighted: preview ? affected.has(r.from) && affected.has(r.to) : r.critical,
        hideLabel: r.id.startsWith('part-') || r.kind === 'owns',
        onAccept:
          canReview && r.source === 'ai-inferred' && !r.confirmed
            ? () => run(() => acceptRelationship(r.id), { onSuccess: () => toast({ tone: 'success', title: 'AI-inferred link accepted', body: r.label }) })
            : undefined,
        onReject:
          canReview && r.source === 'ai-inferred' && !r.confirmed
            ? () => run(() => rejectRelationship(r.id), { onSuccess: () => toast({ tone: 'info', title: 'AI-inferred link rejected', body: r.label }) })
            : undefined,
      }),
    })
  }, [graph.data, layout, groupBy, showAi, criticalOnly, focus, preview, slip, toast, run, canReview])

  const focusRef = focus ? describeNode(focus) : undefined

  const panel = focus && preview && focusRef ? (
    <SlipPanel focusRef={focusRef} slip={slip} setSlip={setSlip} preview={preview} onClose={() => select(null)} />
  ) : (
    <RightPanel selectedNodeId="projects" />
  )

  return (
    <PageFrame subnav panel={panel}>
      <div className="flex h-full min-h-0 flex-col p-6 pb-4">
        <PageHeader
          label="MissionControl"
          title="Dependency intelligence"
          description="Hidden blockers, cross-team dependencies and what breaks if something slips. Click any node to preview its cascade."
        />

        <Card padded={false} className="flex min-h-[680px] flex-1 flex-col overflow-hidden">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-slate-100 px-4 py-2.5">
            <Segmented
              size="xs"
              label="Layout"
              value={layout}
              onChange={setLayout}
              options={[
                { value: 'hierarchical', label: 'Hierarchical' },
                { value: 'force', label: 'Force' },
              ]}
            />
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-500">Group by</span>
              <Segmented
                size="xs"
                label="Group by"
                value={groupBy}
                onChange={setGroupBy}
                options={[
                  { value: 'none', label: 'None' },
                  { value: 'team', label: 'Team' },
                  { value: 'initiative', label: 'Initiative' },
                ]}
              />
            </div>
            <Toggle checked={showAi} onChange={setShowAi} label="Show AI-inferred links" />
            <Toggle checked={criticalOnly} onChange={setCriticalOnly} label="Critical path only" />
            <div className="ml-auto flex items-center gap-3 text-[10.5px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="h-0.5 w-4 bg-slate-500" /> confirmed
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-4 border-t border-dashed border-emerald-500" /> AI-inferred
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-0.5 w-4 bg-rose-400" /> critical path
              </span>
            </div>
          </div>
          <div className="relative min-h-0 flex-1 bg-[#F4F5F7]">
            {graph.loading && !graph.data ? (
              <div className="p-4">
                <SkeletonCard lines={12} />
              </div>
            ) : graph.error ? (
              <div className="p-4">
                <ErrorState error={graph.error} onRetry={graph.reload} />
              </div>
            ) : flow && flow.nodes.length ? (
              <FlowGraph
                nodes={flow.nodes}
                edges={flow.edges}
                onNodeClick={(id) => select(id === focus ? null : id)}
                onPaneClick={() => focus && select(null)}
                fitKey={`${layout}-${groupBy}-${criticalOnly}-${showAi}`}
                ariaLabel="Dependency graph"
                fitPadding={0.03}
              />
            ) : (
              <div className="p-6">
                <EmptyState title="Nothing to show" body="No nodes match the current filters." />
              </div>
            )}
          </div>
        </Card>

        <section className="mt-5" aria-labelledby="hb-h">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="hb-h" className="font-mono text-[11px] font-medium tracking-[0.14em] text-slate-500 uppercase">
              Hidden blockers · cross-team blocks nobody owns
            </h2>
          </div>
          {blockers.loading && !blockers.data ? (
            <SkeletonCard lines={3} />
          ) : blockers.error ? (
            <ErrorState error={blockers.error} onRetry={blockers.reload} />
          ) : !blockers.data?.length ? (
            <EmptyState title="No hidden blockers" body="Every cross-team dependency has an owner." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-3">
              {blockers.data.map((b) => (
                <Card key={`${b.blocker.key}-${b.blocked.key}`} className="flex flex-col">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <AlertTriangle size={13} className="text-rose-500" />
                      <Link to={`/boards?issue=${b.blocker.key}`} className="font-mono text-[11.5px] text-blue-500 hover:underline">
                        {b.blocker.key}
                      </Link>
                      <span className="text-slate-400">blocks</span>
                      <Link to={`/boards?issue=${b.blocked.key}`} className="font-mono text-[11.5px] text-blue-500 hover:underline">
                        {b.blocked.key}
                      </Link>
                    </span>
                    <Pill tone={b.age > 14 ? 'critical' : 'watch'}>{b.age}d old</Pill>
                  </div>
                  <p className="mt-2 text-[12.5px] font-medium text-slate-800">{b.blocker.title}</p>
                  <p className="mt-1 text-[11.5px] text-slate-500">{b.reason}</p>
                  <div className="mt-3 flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="inline-flex items-center gap-1.5 text-slate-600">
                      <Avatar initials={getPerson(b.ownerId)?.initials} teamId={getPerson(b.ownerId)?.teamId} size={18} title={personName(b.ownerId)} />
                      {b.ownerId ? personName(b.ownerId) : <span className="text-rose-500">Unowned</span>}
                      <span className="text-slate-400">· {getTeam(b.blocker.teamId).name} → {getTeam(b.blocked.teamId).name}</span>
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1">
                    {b.impactedGoals.map((g) => (
                      <Link key={g.id} to={g.href}>
                        <Pill tone="info">{g.label}</Pill>
                      </Link>
                    ))}
                  </div>
                  <div className="mt-auto pt-3">
                    <Button size="xs" to={`/simulator?target=${b.blocker.key}&days=14`} icon={<Play size={11} />}>
                      Simulate 14-day slip
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>
    </PageFrame>
  )
}

function SlipPanel({
  focusRef,
  slip,
  setSlip,
  preview,
  onClose,
}: {
  focusRef: EntityRef
  slip: number
  setSlip: (n: number) => void
  preview: ReturnType<typeof simulateNow>
  onClose: () => void
}) {
  const byDepth = new Map<number, typeof preview.affected>()
  for (const a of preview.affected) if (a.depth > 0) byDepth.set(a.depth, [...(byDepth.get(a.depth) ?? []), a])
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-start justify-between gap-2 border-b border-slate-200/80 px-4 pt-4 pb-3">
        <div className="min-w-0">
          <SectionLabel>What breaks if this slips?</SectionLabel>
          <div className="mt-1.5 flex items-center gap-1.5">
            {focusRef.ref && <span className="font-mono text-[11px] text-slate-400">{focusRef.ref}</span>}
            <span className="truncate text-[13.5px] font-semibold text-slate-900">{focusRef.label}</span>
            <GradePill grade={focusRef.grade} note={focusRef.gradeNote} />
          </div>
        </div>
        <IconButton label="Close slip preview" onClick={onClose}>
          <X size={14} />
        </IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <label className="flex items-center justify-between text-[11.5px] text-slate-600" htmlFor="slip">
          Slip <span className="font-mono text-slate-900">{slip} days</span>
        </label>
        <input
          id="slip"
          type="range"
          min={1}
          max={60}
          value={slip}
          onChange={(e) => setSlip(Number(e.target.value))}
          className="range-emerald mt-1.5 w-full"
        />
        <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
          <p className="text-[11px] text-slate-500">Exposure</p>
          <Money value={preview.totals.total} calculations={preview.calculations} size="lg" />
          <p className="mt-1 text-[11px] text-slate-500">
            {preview.affected.length - 1} downstream · {preview.confidence.confirmedPct}% confirmed links
            {preview.confidence.inferred > 0 && <AiTag className="ml-1" label={`${preview.confidence.inferred} AI-inferred`} />}
          </p>
        </div>
        <div className="mt-3 space-y-3">
          {[...byDepth.entries()].map(([depth, list]) => (
            <div key={depth}>
              <p className="font-mono text-[10px] tracking-[0.14em] text-slate-400 uppercase">Depth {depth}</p>
              <ul className="mt-1 space-y-1">
                {list.map((a) => {
                  const r = describeNode(a.id)
                  if (!r) return null
                  return (
                    <li key={a.id} className="flex items-center gap-2 text-[12px]">
                      <span className="min-w-0 flex-1 truncate text-slate-700">
                        {r.ref && <span className="mr-1 font-mono text-[10.5px] text-slate-400">{r.ref}</span>}
                        {r.label}
                      </span>
                      <span className="text-[10px] text-slate-400 capitalize">{r.type}</span>
                      <span className={`font-mono text-[11px] ${a.delayDays < slip ? 'text-amber-600' : 'text-rose-500'}`}>+{a.delayDays}d</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
          {byDepth.size === 0 && <p className="text-xs text-slate-500">Nothing downstream is affected at this slip.</p>}
        </div>
        <IllustrativeNote className="mt-3" />
      </div>
      <div className="border-t border-slate-200/80 px-4 py-3">
        <Button variant="primary" className="w-full" to={`/simulator?target=${focusRef.id}&days=${slip}`} icon={<Play size={13} />}>
          Open in Impact Simulator
        </Button>
      </div>
    </div>
  )
}
