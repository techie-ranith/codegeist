import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import type { Edge, Node } from '@xyflow/react'
import { EDGES, NODES, type MapNode } from '../IntelligenceMap/mapData'
import { FlowGraph } from '../graph/FlowGraph'
import type { IsoNodeData } from '../graph/IsoNode'
import type { LabeledEdgeData } from '../graph/LabeledEdge'
import type { EntityType } from '../../data/types'

const TYPE: Record<MapNode['icon'], EntityType | 'engine'> = {
  brain: 'engine',
  target: 'goal',
  gavel: 'decision',
  folder: 'epic',
  users: 'team',
  ticket: 'issue',
  coins: 'initiative',
  trending: 'initiative',
  wallet: 'initiative',
  shield: 'milestone',
  flag: 'goal',
}

const GRADE = (b: string) => (b.startsWith('AI') ? 'AI' : (b[0] as 'A' | 'B' | 'C'))

/** Small read-only preview of the Impact Map that links to /dashboard. */
export function MapPreview() {
  const { nodes, edges } = useMemo(() => {
    const keep = new Set(['projects', 'strategy', 'decisions', 'goals', 'engine', 'teams', 'jira', 'risk'])
    const nodes: Node[] = NODES.filter((n) => keep.has(n.id)).map((n) => ({
      id: n.id,
      type: 'iso',
      position: { x: n.x * 12, y: n.y * 3.6 },
      draggable: false,
      data: {
        label: n.label,
        type: TYPE[n.icon],
        health: n.status,
        grade: GRADE(n.badge),
        gradeNote: n.badge.includes('watch') ? 'watch' : undefined,
        size: 'sm',
        pulse: n.status === 'attention',
      } satisfies IsoNodeData,
    }))
    const edges: Edge[] = EDGES.filter((e) => keep.has(e.from) && keep.has(e.to)).map((e) => ({
      id: e.id,
      source: e.from,
      target: e.to,
      type: 'labeled',
      data: { label: e.label, tone: e.tone, hideLabel: true } satisfies LabeledEdgeData,
    }))
    return { nodes, edges }
  }, [])

  return (
    <Link
      to="/dashboard"
      className="group relative block h-[260px] overflow-hidden rounded-xl border border-slate-200 bg-[#F4F5F7] transition hover:border-emerald-200"
      aria-label="Open the Impact Map"
    >
      <div className="pointer-events-none h-full">
        <FlowGraph nodes={nodes} edges={edges} interactive={false} controls={false} ariaLabel="Impact map preview" fitPadding={0.08} />
      </div>
      <span className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-md transition group-hover:text-emerald-700">
        Open Impact Map <ArrowUpRight size={13} />
      </span>
    </Link>
  )
}
