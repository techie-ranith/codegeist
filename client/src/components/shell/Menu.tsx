import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Minimal accessible dropdown menu. */
export function Menu({
  trigger,
  children,
  align = 'left',
  label,
  width = 240,
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode
  children: (close: () => void) => ReactNode
  align?: 'left' | 'right'
  label: string
  width?: number
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div ref={ref} className="relative">
      {trigger({ open, toggle: () => setOpen((v) => !v) })}
      {open && (
        <div
          role="menu"
          aria-label={label}
          className={`absolute top-full z-[90] mt-1.5 rounded-xl border border-slate-200 bg-surface p-1 shadow-[0_14px_40px_rgba(15,23,42,0.14)] ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          style={{ width }}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}

export function MenuItem({
  children,
  onSelect,
  active,
  description,
}: {
  children: ReactNode
  onSelect: () => void
  active?: boolean
  description?: string
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={active}
      onClick={onSelect}
      className={`flex w-full flex-col items-start rounded-lg px-2.5 py-1.5 text-left transition ${
        active ? 'bg-emerald-50 text-emerald-800' : 'text-slate-700 hover:bg-slate-50'
      }`}
    >
      <span className="text-xs font-medium">{children}</span>
      {description && <span className="text-[11px] text-slate-500">{description}</span>}
    </button>
  )
}
