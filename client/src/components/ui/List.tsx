import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'

/** A divided list. `bordered` draws its own frame; inside a Card, leave it off. */
export function List({ children, bordered, className = '' }: { children: ReactNode; bordered?: boolean; className?: string }) {
  return <ul className={`divide-y divide-slate-100 ${bordered ? 'rounded-xl border border-slate-200' : ''} ${className}`}>{children}</ul>
}

const SIZE = {
  sm: { pad: 'px-2.5 py-1.5', label: 'text-[12px]', meta: 'text-[11px]' },
  md: { pad: 'px-3 py-2', label: 'text-[12.5px]', meta: 'text-[11px]' },
  lg: { pad: 'px-4 py-3', label: 'text-[14px]', meta: 'text-[12.5px]' },
} as const

/**
 * One row of a List: an optional leading mark, a label with an optional muted line
 * under it, then trailing values. The whole row is a link when `to` is set.
 * `inset={false}` drops the horizontal padding, for rows inside a padded Card.
 */
export function ListRow({
  to,
  leading,
  label,
  meta,
  trailing,
  chevron,
  strong,
  size = 'md',
  inset = true,
  className = '',
}: {
  to?: string
  leading?: ReactNode
  label: ReactNode
  meta?: ReactNode
  trailing?: ReactNode
  /** A chevron after the trailing values, for rows that open something. */
  chevron?: boolean
  /** Medium-weight label. */
  strong?: boolean
  size?: keyof typeof SIZE
  inset?: boolean
  className?: string
}) {
  const s = SIZE[size]
  const cls = `flex items-center gap-3 ${inset ? s.pad : s.pad.replace(/px-\S+/, '')} ${className}`
  const body = (
    <>
      {leading}
      <span className="min-w-0 flex-1">
        <span className={`block truncate ${s.label} ${strong ? 'font-medium text-slate-900' : 'text-slate-800'}`}>{label}</span>
        {meta != null && meta !== '' && <span className={`block truncate ${s.meta} text-slate-500`}>{meta}</span>}
      </span>
      {trailing}
      {chevron && <ChevronRight size={14} className="shrink-0 text-slate-300" aria-hidden />}
    </>
  )
  return (
    <li>
      {to ? (
        <Link to={to} className={`${cls} hover:bg-slate-50`}>
          {body}
        </Link>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  )
}

/** A label/value table, as in the "nothing is written until you confirm" previews. */
export function DefinitionList({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <dl className={`divide-y divide-slate-100 rounded-xl border border-slate-200 text-[12.5px] ${className}`}>{children}</dl>
}

export function DefinitionRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] items-center gap-3 px-3 py-2.5">
      <dt className="text-[11.5px] text-slate-500">{label}</dt>
      <dd className="min-w-0 text-slate-800">{children}</dd>
    </div>
  )
}
