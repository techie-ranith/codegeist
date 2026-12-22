import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Play, X } from 'lucide-react'
import { PageFrame, PageHeader } from '../../components/shell/PageFrame'
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  Money,
  SkeletonCard,
  Toggle,
  useToast } from '../../components/ui'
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

  // One clear layout: top-down, ungrouped, with suggested links shown dashed.
  const layout = 'hierarchical' as 'hierarchical' | 'force'
  const groupBy = 'none' as GroupBy
  const showAi = true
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
    false
  )

  return (
    <PageFrame panel={panel}>
      <div className="flex h-full min-h-0 flex-col p-6 pb-4">
        <PageHeader
          title="Dependencies"
          description="What is waiting on what. Click an item to see what a delay would hit."
        />

        <Card padded={false} className="flex min-h-[680px] flex-1 flex-col overflow-hidden">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-slate-100 px-4 py-2.5">
            <Toggle checked={criticalOnly} onChange={setCriticalOnly} label="Only the critical path" />
            <p className="ml-auto text-[11.5px] text-slate-500">Red: the critical path. Dashed: suggested, not yet confirmed.</p>
          </div>
          <div className="relative min-h-0 flex-1 bg-canvas">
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
            <h2 id="hb-h" className="text-[15px] font-semibold tracking-tight text-slate-900">
              Blocked across teams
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
                  <Link to={`/boards?issue=${b.blocker.key}`} className="text-[13px] font-medium text-slate-800 hover:text-emerald-700">
                    {b.blocker.title}
                  </Link>
                  <p className="mt-1 text-[12px] text-slate-500">
                    {b.blocker.key} holds up {b.blocked.key} “{b.blocked.title}” ({getTeam(b.blocked.teamId).name}) · {b.age} days
                  </p>
                  <p className="mt-1 text-[12px] text-slate-500">Owner: {b.ownerId ? personName(b.ownerId) : <span className="text-rose-500">nobody</span>}</p>
                  <div className="mt-auto pt-3">
                    <Button size="xs" to={`/simulator?target=${b.blocker.key}&days=14`} icon={<Play size={11} />}>
                      What if it slips?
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
          <p className="text-[12.5px] text-slate-500">If this is late</p>
          <p className="mt-0.5 truncate text-[14px] font-semibold text-slate-900">{focusRef.label}</p>
        </div>
        <IconButton label="Close slip preview" onClick={onClose}>
          <X size={14} />
        </IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <label className="flex items-center justify-between text-[11.5px] text-slate-600" htmlFor="slip">
          Delay <span className="text-slate-900">{slip} days</span>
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
        <div className="mt-3 rounded-xl border border-slate-200 bg-surface p-3">
          <p className="text-[12px] text-slate-500">It would cost</p>
          <Money value={preview.totals.total} calculations={preview.calculations} size="lg" />
        </div>
        <p className="mt-4 text-[12px] font-medium text-slate-500">It would also delay</p>
        <ul className="mt-1.5 space-y-1">
          {[...byDepth.values()].flat().map((a) => {
            const r = describeNode(a.id)
            if (!r) return null
            return (
              <li key={a.id} className="flex items-center gap-2 text-[12.5px]">
                <span className="min-w-0 flex-1 truncate text-slate-700">{r.label}</span>
                <span className={`text-[11.5px] ${a.delayDays < slip ? 'text-amber-600' : 'text-rose-500'}`}>+{a.delayDays}d</span>
              </li>
            )
          })}
          {byDepth.size === 0 && <li className="text-xs text-slate-500">Nothing else.</li>}
        </ul>
      </div>
      <div className="border-t border-slate-200/80 px-4 py-3">
        <Button variant="primary" className="w-full" to={`/simulator?target=${focusRef.id}&days=${slip}`} icon={<Play size={13} />}>
          Open in What-if
        </Button>
      </div>
    </div>
  )
}
