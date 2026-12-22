import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Flag, Ticket } from 'lucide-react'
import { Chip } from '../ui'
import type { AskSource } from '../../services/explain'

/** What the person typed, right-aligned. */
export function UserMessage({ children, size = 'md' }: { children: ReactNode; size?: 'sm' | 'md' }) {
  return (
    <div className="flex justify-end">
      <p
        className={`w-fit rounded-2xl rounded-br-md bg-ink text-white ${
          size === 'sm' ? 'max-w-[85%] px-3 py-2 text-[12.5px]' : 'max-w-[80%] px-4 py-2.5 text-[13px]'
        }`}
      >
        {children}
      </p>
    </div>
  )
}

/** Three bouncing dots while an answer is on its way. */
export function TypingIndicator({ label = 'Thinking…' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[12.5px] text-slate-500" role="status">
      <span className="flex gap-1" aria-hidden>
        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400" />
        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400 [animation-delay:120ms]" />
        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400 [animation-delay:240ms]" />
      </span>
      {label}
    </span>
  )
}

/** Questions to ask next, as chips. */
export function SuggestionChips({
  prompts,
  onPick,
  size = 'md',
  disabled,
  className = '',
}: {
  prompts: readonly string[]
  onPick: (prompt: string) => void
  size?: 'sm' | 'md'
  disabled?: boolean
  className?: string
}) {
  if (!prompts.length) return null
  return (
    <div className={`flex flex-wrap gap-1.5 ${className}`}>
      {prompts.map((p) => (
        <Chip key={p} size={size} disabled={disabled} onClick={() => onPick(p)}>
          {p}
        </Chip>
      ))}
    </div>
  )
}

const SOURCE_ICON = { jira: Ticket, confluence: BookOpen, goal: Flag }

/** Where an answer's facts come from: a Jira item, a Confluence page or a goal. */
export function SourceChip({ source }: { source: AskSource }) {
  const Icon = SOURCE_ICON[source.kind]
  return (
    <Link
      to={source.href}
      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-surface px-2 py-0.5 text-[11px] text-slate-600 hover:border-blue-200 hover:text-blue-600"
    >
      <Icon size={11} className={source.kind === 'jira' ? 'text-blue-400' : source.kind === 'confluence' ? 'text-blue-500' : 'text-emerald-500'} />
      {source.label}
    </Link>
  )
}
