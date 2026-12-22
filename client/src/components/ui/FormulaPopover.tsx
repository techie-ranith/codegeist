import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Calculator, X } from 'lucide-react'
import type { Calculation } from '../../lib/impact'
import { usd, usdShort } from '../../lib/format'

type Props = {
  calculations: Calculation[]
  title?: string
  /** Optional summary line, e.g. "A + B = C". */
  note?: string
  /** Show the text link instead of the icon. */
  variant?: 'icon' | 'link'
  className?: string
}

/** "How is this calculated?" — shows the deterministic formula and its inputs. */
export function FormulaPopover({ calculations, title = 'How is this calculated?', note, variant = 'icon', className = '' }: Props) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean }>({ top: 0, left: 0, above: false })
  const btn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const id = useId()

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect()
    if (!r) return
    const width = 340
    const left = Math.min(Math.max(12, r.left + r.width / 2 - width / 2), window.innerWidth - width - 12)
    const panelH = panel.current?.offsetHeight ?? 260
    const above = r.bottom + panelH + 12 > window.innerHeight && r.top > panelH + 12
    setPos({ top: above ? r.top - panelH - 8 : r.bottom + 8, left, above })
  }, [])

  useLayoutEffect(() => {
    if (open) place()
  }, [open, place])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        btn.current?.focus()
      }
    }
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (!panel.current?.contains(t) && !btn.current?.contains(t)) setOpen(false)
    }
    const close = () => setOpen(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [open])

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={title}
        title={title}
        onClick={(e) => {
          e.stopPropagation()
          e.preventDefault()
          setOpen((v) => !v)
        }}
        className={
          variant === 'icon'
            ? `inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-emerald-600 ${className}`
            : `inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 hover:text-emerald-700 hover:underline ${className}`
        }
      >
        <Calculator size={variant === 'icon' ? 12 : 11} strokeWidth={1.75} />
        {variant === 'link' && 'How is this calculated?'}
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            id={id}
            role="dialog"
            aria-label={title}
            className="fixed z-[200] w-[340px] rounded-xl border border-slate-200 bg-surface p-3.5 text-left shadow-[0_18px_50px_rgba(15,23,42,0.18)]"
            style={{ top: pos.top, left: pos.left }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-[13px] font-semibold text-slate-900">{title}</p>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setOpen(false)}
                className="rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={13} />
              </button>
            </div>
            <div className="mt-2 max-h-[320px] space-y-3 overflow-y-auto pr-1">
              {calculations.length === 0 && <p className="text-xs text-slate-500">No exposure: nothing downstream carries a financial input.</p>}
              {calculations.map((c) => (
                <div key={c.id}>
                  <p className="text-[11px] font-medium text-slate-500">{c.label}</p>
                  <p className="mt-1 rounded-lg bg-slate-50 px-2.5 py-2 font-mono text-[11.5px] leading-relaxed text-slate-800">
                    {c.expression}
                  </p>
                  {c.inputs.length > 0 && (
                    <dl className="mt-1.5 grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 text-[11px]">
                      {c.inputs.map((i) => (
                        <FormulaInput key={i.label} label={i.label} value={i.value} />
                      ))}
                    </dl>
                  )}
                </div>
              ))}
              {note && (
                <p className="rounded-lg border border-emerald-100 bg-emerald-50/60 px-2.5 py-2 font-mono text-[11.5px] text-emerald-800">{note}</p>
              )}
            </div>
            <p className="mt-3 border-t border-slate-100 pt-2 text-[10.5px] leading-snug text-slate-400">
              Deterministic · computed by ImpactMesh from owned business inputs. AI does not produce these numbers. Illustrative —
              demo assumptions.
            </p>
          </div>,
          document.body,
        )}
    </>
  )
}

function FormulaInput({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="truncate text-slate-500">{label}</dt>
      <dd className="text-right font-mono text-slate-700">{value}</dd>
    </>
  )
}

/** A money figure that always carries its formula. */
export function Money({
  value,
  calculations,
  note,
  short,
  size = 'md',
  className = '',
  title,
  suffix,
}: {
  value: number
  calculations: Calculation[]
  note?: string
  short?: boolean
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
  title?: string
  suffix?: ReactNode
}) {
  const sizeCls = { sm: 'text-xs', md: 'text-sm', lg: 'text-xl', xl: 'text-3xl tracking-tight' }[size]
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <span className={`font-mono font-medium text-slate-900 tabular-nums ${sizeCls}`}>{short ? usdShort(value) : usd(value)}</span>
      {suffix}
      <FormulaPopover calculations={calculations} note={note} title={title} />
    </span>
  )
}
