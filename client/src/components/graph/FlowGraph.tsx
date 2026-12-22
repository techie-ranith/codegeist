import { useEffect, useMemo, type ReactNode } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useNodesInitialized,
  useReactFlow,
  type Edge,
  type Node,
  type NodeMouseHandler,
} from '@xyflow/react'
import { IsoNode, LaneNode, type IsoNodeData } from './IsoNode'
import { EdgeMarkers, LabeledEdge, type EdgeTone, type LabeledEdgeData } from './LabeledEdge'
import type { GraphEntity, Relationship } from '../../data/types'
import { forceLayout, layeredLayout, type Point } from '../../lib/layout'

const nodeTypes = { iso: IsoNode, lane: LaneNode }
const edgeTypes = { labeled: LabeledEdge }

type Props = {
  nodes: Node[]
  edges: Edge[]
  onNodeClick?: (id: string) => void
  onPaneClick?: () => void
  interactive?: boolean
  controls?: boolean
  className?: string
  /** Changing this re-fits the viewport. */
  fitKey?: string
  minZoom?: number
  maxZoom?: number
  ariaLabel: string
  children?: ReactNode
  fitPadding?: number
}

/** Re-fits once nodes are measured and whenever `fitKey` changes. */
function Fitter({ fitKey, padding, count }: { fitKey?: string; padding: number; count: number }) {
  const rf = useReactFlow()
  const initialized = useNodesInitialized()
  useEffect(() => {
    if (!initialized) return
    const t = setTimeout(() => rf.fitView({ padding, duration: 250 }), 20)
    return () => clearTimeout(t)
  }, [initialized, fitKey, rf, padding, count])
  return null
}

/** React Flow canvas with the ImpactMesh dot grid, iso nodes and labelled edges. */
export function FlowGraph({
  nodes,
  edges,
  onNodeClick,
  onPaneClick,
  interactive = true,
  controls = true,
  className = '',
  fitKey,
  minZoom = 0.25,
  maxZoom = 1.6,
  ariaLabel,
  children,
  fitPadding = 0.18,
}: Props) {
  const handleClick: NodeMouseHandler = (_, node) => {
    if (node.type === 'iso') onNodeClick?.(node.id)
  }
  return (
    <div className={`relative h-full w-full ${className}`} role="group" aria-label={ariaLabel}>
      <ReactFlowProvider>
        <EdgeMarkers />
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodeClick={handleClick}
          onPaneClick={onPaneClick}
          fitView
          fitViewOptions={{ padding: fitPadding }}
          minZoom={minZoom}
          maxZoom={maxZoom}
          nodesDraggable={interactive}
          nodesConnectable={false}
          elementsSelectable={interactive}
          panOnDrag={interactive}
          zoomOnScroll={interactive}
          zoomOnPinch={interactive}
          zoomOnDoubleClick={false}
          preventScrolling={interactive}
          proOptions={{ hideAttribution: true }}
          className="im-flow"
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color="var(--color-slate-300)" />
          {controls && interactive && <Controls showInteractive={false} position="bottom-left" />}
          <Fitter fitKey={fitKey} padding={fitPadding} count={nodes.length} />
          {children}
        </ReactFlow>
      </ReactFlowProvider>
    </div>
  )
}

// ── Building flow elements from the org graph ──────────────────────────────

export function edgeTone(r: Pick<Relationship, 'kind' | 'critical'>): EdgeTone {
  if (r.critical) return 'red'
  switch (r.kind) {
    case 'drives':
      return 'orange'
    case 'blocks':
      return 'orange'
    case 'delivers':
    case 'contributes':
      return 'green'
    case 'depends':
      return 'blue'
    case 'owns':
      return 'purple'
    default:
      return 'slate'
  }
}

export type BuildOptions = {
  entities: GraphEntity[]
  relationships: Relationship[]
  layout?: 'hierarchical' | 'force'
  groupOf?: (e: GraphEntity) => string | undefined
  laneLabel?: (group: string) => string
  /** Per-node overrides for highlighting, cascade and selection. */
  nodeData?: (e: GraphEntity) => Partial<IsoNodeData>
  edgeData?: (r: Relationship) => Partial<LabeledEdgeData>
  size?: 'md' | 'sm'
  colGap?: number
  rowGap?: number
  /** Fixed column for an entity type, e.g. decisions always first. */
  rankOf?: (e: GraphEntity) => number | undefined
  direction?: 'LR' | 'TB'
}

export function buildFlow(opts: BuildOptions): { nodes: Node[]; edges: Edge[] } {
  const { entities, relationships } = opts
  const ids = entities.map((e) => e.id)
  const idSet = new Set(ids)
  const rels = relationships.filter((r) => idSet.has(r.from) && idSet.has(r.to) && !r.rejected)
  const byId = new Map(entities.map((e) => [e.id, e]))
  const groupOf = opts.groupOf ? (id: string) => opts.groupOf!(byId.get(id)!) ?? 'Other' : undefined
  const { positions, lanes } = layeredLayout(ids, rels, {
    colGap: opts.colGap ?? (opts.size === 'sm' ? 190 : 250),
    rowGap: opts.rowGap ?? (opts.size === 'sm' ? 140 : 175),
    groupOf,
    fixedRank: opts.rankOf ? (id) => opts.rankOf!(byId.get(id)!) : undefined,
    direction: opts.direction,
  })
  let pos: Record<string, Point> = positions
  if (opts.layout === 'force') pos = forceLayout(ids, rels, positions)

  const nodes: Node[] = []
  if (opts.layout !== 'force') {
    for (const lane of lanes) {
      nodes.push({
        id: `lane-${lane.group}`,
        type: 'lane',
        position: { x: lane.x, y: lane.y },
        data: { label: opts.laneLabel?.(lane.group) ?? lane.group, width: lane.width, height: lane.height },
        selectable: false,
        draggable: false,
        focusable: false,
        zIndex: -1,
      })
    }
  }
  for (const e of entities) {
    nodes.push({
      id: e.id,
      type: 'iso',
      position: pos[e.id],
      data: {
        label: e.label,
        type: e.type,
        health: e.health,
        grade: e.grade,
        gradeNote: e.gradeNote,
        sub: e.ref,
        size: opts.size,
        direction: opts.direction,
        floor: e.type === 'team' ? 'violet' : undefined,
        ...opts.nodeData?.(e),
      } satisfies IsoNodeData,
    })
  }
  const edges: Edge[] = rels.map((r) => ({
    id: r.id,
    source: r.from,
    target: r.to,
    type: 'labeled',
    data: {
      label: r.label,
      tone: edgeTone(r),
      inferred: r.source === 'ai-inferred' && !r.confirmed,
      aiAccepted: r.source === 'ai-inferred' && r.confirmed,
      ...opts.edgeData?.(r),
    } satisfies LabeledEdgeData,
  }))
  return { nodes, edges }
}

export function useFlow(opts: BuildOptions, deps: unknown[]) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => buildFlow(opts), deps)
}
