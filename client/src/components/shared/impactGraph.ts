import type { GraphEntity, Relationship } from '../../data/types'
import type { SimulationResult } from '../../lib/impact'
import { describeNode, graphSnapshot } from '../../services'
import { buildFlow } from '../graph/FlowGraph'

/** Converts any graph id (entity or issue) into a GraphEntity for rendering. */
export function toEntity(id: string): GraphEntity | undefined {
  const e = graphSnapshot().entityById.get(id)
  if (e) return e
  const r = describeNode(id)
  if (!r) return undefined
  return { id, type: r.type, label: r.label, ref: r.ref, health: r.health, grade: r.grade, slackDays: 0, description: '' }
}

/** Relationship-shaped edges among `ids`, including Jira issue edges. */
export function edgesAmong(ids: Set<string>): Relationship[] {
  return graphSnapshot()
    .edges.filter((e) => ids.has(e.from) && ids.has(e.to) && e.kind !== 'owns' && !e.rejected)
    .map((e) => ({
      id: e.id,
      from: e.from,
      to: e.to,
      kind: e.kind === 'rolls-up' ? 'delivers' : e.kind,
      label: e.label,
      source: e.source,
      confirmed: e.confirmed,
    }))
}

/** Flow elements for a simulation: cascade columns by depth, red/amber floors, sequential lighting. */
export function simulationFlow(result: SimulationResult, opts: { runId: string; animate?: boolean; size?: 'md' | 'sm' }) {
  const depth = new Map<string, number>()
  for (const a of result.affected) depth.set(a.id, a.depth)
  for (const a of result.absorbed) if (!depth.has(a.id)) depth.set(a.id, a.depth)
  const ids = new Set(depth.keys())
  const entities = [...ids].map(toEntity).filter((e): e is GraphEntity => Boolean(e))
  const affected = new Map(result.affected.map((a) => [a.id, a]))
  const path = new Set(result.pathEdgeIds)
  const step = opts.animate === false ? 0 : 380

  return buildFlow({
    entities,
    relationships: edgesAmong(ids),
    size: opts.size,
    rankOf: (e) => depth.get(e.id),
    nodeData: (e) => {
      const a = affected.get(e.id)
      if (!a) return { dimmed: true, sub: `absorbed by slack`, runId: opts.runId }
      return {
        lit: a.depth === 0 ? 'target' : a.delayDays < result.delayDays ? 'partial' : 'hit',
        litDelay: a.depth * step,
        delay: a.depth === 0 ? undefined : a.delayDays,
        runId: opts.runId,
      }
    },
    edgeData: (r) => ({ highlighted: path.has(r.id), dimmed: !path.has(r.id), tone: path.has(r.id) ? 'red' : 'slate' }),
  })
}
