import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Avatar, Card, List, ListRow, Money } from '../ui'
import { FlowGraph } from '../graph/FlowGraph'
import { simulationFlow } from '../shared/impactGraph'
import { GoalRow } from '../shared/GoalRow'
import { JiraApproveModal } from '../shared/JiraApproveModal'
import { InterventionCards } from '../simulator/SimulatorParts'
import { getTeam, type EvaluatedIntervention } from '../../services'
import { usd } from '../../lib/format'
import type { AskAnswer, AskBlock } from '../../services/explain'

type Props = { answer: AskAnswer; compact?: boolean }

/**
 * Renders an answer's blocks as the app's own components: a money figure with its
 * formula, the delay cascade, costed options you can approve into Jira, a person,
 * goal lights, linked rows. `compact` is for the chat bubble.
 */
export function AnswerBlocks({ answer, compact }: Props) {
  const [approving, setApproving] = useState<EvaluatedIntervention | null>(null)
  const blocks = answer.blocks ?? []
  if (!blocks.length) return null
  return (
    <div className={compact ? 'space-y-2' : 'mt-4 space-y-3'}>
      {blocks.map((b, i) => (
        <Block key={`${b.type}-${i}`} block={b} answer={answer} compact={compact} onApprove={setApproving} />
      ))}
      <JiraApproveModal open={Boolean(approving)} onClose={() => setApproving(null)} draft={approving?.jira ?? null} context={approving?.title} />
    </div>
  )
}

function Block({ block, answer, compact, onApprove }: Props & { block: AskBlock; onApprove: (i: EvaluatedIntervention) => void }) {
  switch (block.type) {
    case 'figure':
      return <FigureBlock {...block} compact={compact} />
    case 'impact':
      return answer.sim ? <ImpactBlock answer={answer} compact={compact} /> : null
    case 'options':
      return <OptionsBlock {...block} compact={compact} onApprove={onApprove} />
    case 'person':
      return <PersonBlock {...block} compact={compact} />
    case 'goals':
      return (
        <List bordered>
          {block.items.map((g) => (
            <GoalRow key={g.id} goal={g} size={compact ? 'sm' : 'md'} />
          ))}
        </List>
      )
    case 'list':
      return <LinksBlock answer={answer} compact={compact} />
  }
}

function FigureBlock({ label, value, calculations, note, compact }: Extract<AskBlock, { type: 'figure' }> & { compact?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-200 px-3 py-2.5">
      <p className="text-[11.5px] text-slate-500">{label}</p>
      <Money value={value} calculations={calculations} note={note} size={compact ? 'lg' : 'xl'} />
    </div>
  )
}

function ImpactBlock({ answer, compact }: { answer: AskAnswer; compact?: boolean }) {
  const sim = answer.sim!
  // The mini graph shows the first two hops; the full cascade lives in What-if.
  const flow = useMemo(() => {
    if (compact) return null
    const r = sim.result
    const near = r.affected.filter((a) => a.depth <= 2)
    return simulationFlow(
      { ...r, affected: near, absorbed: r.absorbed.filter((a) => a.depth <= 2), pathEdgeIds: near.flatMap((a) => (a.viaEdgeId ? [a.viaEdgeId] : [])) },
      { runId: answer.id, size: 'sm' },
    )
  }, [answer.id, compact, sim.result])
  const cost = (
    <div className="rounded-xl border border-slate-200 p-3">
      <p className="text-[12px] text-slate-500">Cost if {sim.days} days late</p>
      <Money value={sim.result.totals.total} calculations={sim.result.calculations} size={compact ? 'lg' : 'xl'} />
      <p className="mt-2 text-[12px] text-slate-500">Delays {sim.result.affected.length - 1} other things</p>
    </div>
  )
  if (!flow) return cost
  return (
    <div className="grid gap-3 md:grid-cols-[1.5fr_1fr]">
      <div className="h-[220px] overflow-hidden rounded-xl border border-slate-200 bg-canvas">
        <FlowGraph nodes={flow.nodes} edges={flow.edges} controls={false} ariaLabel="Cascade mini-graph" fitKey={answer.id} fitPadding={0.1} />
      </div>
      {cost}
    </div>
  )
}

function OptionsBlock({
  targetId,
  days,
  items,
  compact,
  onApprove,
}: Extract<AskBlock, { type: 'options' }> & { compact?: boolean; onApprove: (i: EvaluatedIntervention) => void }) {
  // The bubble has room for the recommended option; the rest are a click away.
  const shown = compact ? items.filter((i) => i.recommended).slice(0, 1) : items
  const rest = items.length - (shown.length || 1)
  return (
    <div className="space-y-1.5">
      <InterventionCards interventions={shown.length ? shown : items.slice(0, 1)} onApprove={onApprove} stacked={compact || items.length < 3} />
      {compact && rest > 0 && (
        <Link to={`/simulator?target=${targetId}&days=${days}`} className="inline-flex items-center gap-1 text-[11.5px] font-medium text-emerald-700 hover:underline">
          {rest} more option{rest === 1 ? '' : 's'} in What-if <ChevronRight size={12} />
        </Link>
      )}
    </div>
  )
}

function PersonBlock({ person, decisions, open, blocked, deferred, compact }: Extract<AskBlock, { type: 'person' }> & { compact?: boolean }) {
  const stats: [string, string][] = [
    ['Decisions', String(decisions)],
    ['Open items', String(open)],
    ['Blocked', String(blocked)],
    ['Value held back', deferred ? usd(deferred) : '—'],
  ]
  return (
    <Card padded={false} className="p-3">
      <div className="flex items-center gap-3">
        <Avatar initials={person.initials} teamId={person.teamId} size={compact ? 30 : 36} title={person.name} />
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-semibold text-slate-900">{person.name}</p>
          <p className="truncate text-[12px] text-slate-500">
            {person.role} · {getTeam(person.teamId).name}
          </p>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-4 gap-2">
        {stats.map(([k, v]) => (
          <div key={k}>
            <dt className="text-[10.5px] text-slate-500">{k}</dt>
            <dd className={`text-[13px] font-semibold tabular-nums ${k === 'Blocked' && blocked ? 'text-rose-600' : 'text-slate-900'}`}>{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

function LinksBlock({ answer, compact }: { answer: AskAnswer; compact?: boolean }) {
  const items = answer.list ?? []
  if (!items.length) return null
  return (
    <List bordered className={compact ? 'rounded-lg' : ''}>
      {(compact ? items.slice(0, 4) : items).map((l) => (
        <ListRow
          key={l.label}
          to={l.href}
          size={compact ? 'sm' : 'md'}
          strong={!compact}
          label={l.label}
          meta={compact ? undefined : l.meta}
          trailing={l.value && <span className={`font-mono text-slate-700 ${compact ? 'text-[11.5px]' : 'text-[12px]'}`}>{l.value}</span>}
          chevron={compact}
        />
      ))}
    </List>
  )
}
