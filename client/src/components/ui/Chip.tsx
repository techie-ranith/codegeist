import type { ButtonHTMLAttributes, ReactNode } from 'react'

const SIZE = {
  sm: 'px-2.5 py-1 text-[11.5px]',
  md: 'px-3 py-1.5 text-[12px]',
} as const

/** A rounded, clickable suggestion: a question to ask, a filter to apply. */
export function Chip({
  size = 'md',
  icon,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { size?: keyof typeof SIZE; icon?: ReactNode }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center gap-1 rounded-full border border-slate-200 bg-surface text-left text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-50 ${SIZE[size]} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  )
}
