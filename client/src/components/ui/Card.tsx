import type { HTMLAttributes, ReactNode } from 'react'

type CardProps = HTMLAttributes<HTMLDivElement> & {
  selected?: boolean
  padded?: boolean
  interactive?: boolean
}

export function Card({ selected, padded = true, interactive, className = '', children, ...rest }: CardProps) {
  return (
    <div
      className={`rounded-xl border ${
        selected ? 'border-emerald-200 bg-emerald-50/50' : 'border-slate-200 bg-surface'
      } shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_14px_rgba(15,23,42,0.03)] ${
        interactive ? 'transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(15,23,42,0.08)]' : ''
      } ${padded ? 'p-4' : ''} ${className}`}
      {...rest}
    >
      {children}
    </div>
  )
}

/** Small letter-spaced mono label, e.g. "C1 CONTEXT" / "SYSTEM". */
export function SectionLabel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <h3 className={`font-mono text-[11px] font-medium tracking-[0.14em] text-slate-500 uppercase ${className}`}>
      {children}
    </h3>
  )
}

export function CardHeader({
  label,
  title,
  actions,
  className = '',
}: {
  label?: ReactNode
  title?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <div className={`mb-3 flex items-start justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        {label && <SectionLabel>{label}</SectionLabel>}
        {title && <h2 className="mt-0.5 text-[15px] font-semibold tracking-tight text-slate-900">{title}</h2>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}
