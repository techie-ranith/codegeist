import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { usd } from '../../lib/format'

/**
 * An inline money/percent/date input that commits on Enter or blur and explains a
 * value it won't save. Read-only for people whose role can't edit financial inputs.
 */
export function FieldInput({
  label,
  kind,
  value,
  onSave,
  readOnly = false,
}: {
  label: string
  kind: 'usd' | 'pct' | 'date'
  value: number | string
  onSave: (v: number | string) => void
  /** Financial inputs are owned by people with the CFO role; everyone else sees them read-only. */
  readOnly?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)
  const commit = () => {
    if (draft === null) return
    const cleaned = draft.replace(/[$,%\s]/g, '')
    const v = kind === 'date' ? draft : Number(cleaned)
    if (kind === 'date' ? !draft : cleaned === '' || Number.isNaN(v) || (v as number) < 0) {
      setInvalid(true)
      setDraft(null)
      return
    }
    setInvalid(false)
    if (String(v) !== String(value)) onSave(v)
    setDraft(null)
  }
  const display = kind === 'usd' ? usd(Number(value)) : kind === 'pct' ? `${value}%` : String(value)
  return (
    <label className="block">
      <span className="flex items-center gap-1 text-[10.5px] text-slate-500">
        {label} {!readOnly && <Pencil size={9} className="text-slate-300" />}
      </span>
      <input
        readOnly={readOnly}
        title={readOnly ? 'Only the CFO role can edit financial inputs.' : undefined}
        type={kind === 'date' ? 'date' : 'text'}
        inputMode={kind === 'date' ? undefined : 'decimal'}
        value={draft ?? (kind === 'date' ? String(value) : display)}
        onFocus={() => !readOnly && setDraft(String(value))}
        onChange={(e) => {
          setDraft(e.target.value)
          setInvalid(false)
        }}
        aria-invalid={invalid || undefined}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'Escape') {
            setDraft(null)
            ;(e.target as HTMLInputElement).blur()
          }
        }}
        className={`mt-0.5 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-[12.5px] text-slate-800 outline-none ${
          readOnly ? 'cursor-default bg-slate-50' : 'bg-surface focus:border-emerald-300 focus:ring-2 focus:ring-emerald-100'
        } ${invalid ? 'border-rose-300' : ''}`}
      />
      {invalid && (
        <span role="alert" className="mt-0.5 block text-[10.5px] text-rose-600">
          {kind === 'date' ? 'Pick a date.' : 'Enter a plain number, e.g. 1200000. Not saved.'}
        </span>
      )}
    </label>
  )
}
