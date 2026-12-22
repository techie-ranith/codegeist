import type { Health } from '../../data/types'
import type { BriefGoal } from '../../services'
import { ListRow, Money } from '../ui'
import { ROUTES } from '../../routes'

const LIGHT: Record<Health, string> = { healthy: 'bg-emerald-500', watch: 'bg-amber-400', attention: 'bg-rose-500', info: 'bg-sky-400' }

/** A green/amber/red light for a health value. */
export function HealthLight({ health, className = '' }: { health: Health; className?: string }) {
  return <span className={`h-3 w-3 shrink-0 rounded-full ${LIGHT[health]} ${className}`} aria-hidden />
}

export type GoalSummary = Pick<BriefGoal, 'id' | 'title' | 'health' | 'status' | 'ownerName' | 'exposure'>

/** One goal as a row: its light, status and owner, and what a slip of the work behind it would cost. */
export function GoalRow({ goal, size = 'lg' }: { goal: GoalSummary; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <ListRow
      to={`${ROUTES.explore}?id=${goal.id}`}
      size={size}
      strong
      leading={<HealthLight health={goal.health} className={size === 'sm' ? '!h-2.5 !w-2.5' : ''} />}
      label={goal.title}
      meta={`${goal.status} · ${goal.ownerName}`}
      trailing={
        goal.exposure.total > 0 && (
          <span className="text-right text-[12px] text-slate-500">
            <Money value={goal.exposure.total} calculations={goal.exposure.calcs} short size="sm" />
            {size !== 'sm' && <span className="block">if {goal.exposure.days} days late</span>}
          </span>
        )
      }
    />
  )
}
