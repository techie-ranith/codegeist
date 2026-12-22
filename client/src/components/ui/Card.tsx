import type { HTMLAttributes, ReactNode } from 'react'

type CardProps = HTMLAttributes<HTMLDivElement> & {
  selected?: boolean
  padded?: boolean
  interactive?: boolean
}

export function Card({ selected, padded = true, interactive, className = '', children, ...rest }: CardProps) {
  return (
    <div
      className={`rounded-2xl border ${
        selected ? 'border-emerald-200 bg-emerald-50/50' : 'border-slate-200/70 bg-surface'
      } shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-12px_rgba(15,23,42,0.08)] ${
        interactive ? 'transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_32px_-12px_rgba(15,23,42,0.16)]' : ''
      } ${padded ? 'p-4' : ''} ${className}`}
      {...rest}
    >
      {children}
    </div>
  )
}

/** Small plain section label. */
export function SectionLabel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <h3 className={`text-[12.5px] font-medium text-slate-500 ${className}`}>{children}</h3>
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
        {/* A title says it all; the small label is only used when there is no title. */}
        {title ? (
          <h2 className="text-[15px] font-semibold tracking-tight text-slate-900">{title}</h2>
        ) : (
          label && <SectionLabel>{label}</SectionLabel>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}
