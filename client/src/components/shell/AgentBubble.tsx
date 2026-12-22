import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUp, BookOpen, Bot, ExternalLink, Flag, Maximize2, Minimize2, Ticket, X } from 'lucide-react'
import { usePlatform } from '../../forge/Platform'
import { useToast } from '../ui'
import { AnswerBlocks } from '../chat/AnswerBlocks'
import { SuggestionChips, TypingIndicator, UserMessage } from '../chat/ChatParts'
import { ask, SUGGESTED_PROMPTS, type AskAnswer } from '../../services/explain'

type Msg = { id: string; prompt: string; answer?: AskAnswer; error?: string; rovo?: 'sent' | 'failed' }

const STARTERS = ['Give me this week’s executive brief', ...SUGGESTED_PROMPTS.slice(0, 3)]

/**
 * The ImpactMesh Impact Analyst, one click away on every page.
 *
 * Rovo's own chat can't be embedded in a Forge app; it opens in Rovo's panel through
 * `rovo.open()`. So the bubble does both: where Rovo is enabled each question goes to
 * the Rovo agent, and the same deterministic engine answers in the bubble at once, so
 * the figures match and the web demo works without Rovo.
 */
export function AgentBubble() {
  const platform = usePlatform()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  /** Larger panel, with answers in full: this bubble is the only place to ask now. */
  const [wide, setWide] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [msgs])

  const patch = (id: string, p: Partial<Msg>) => setMsgs((m) => m.map((x) => (x.id === id ? { ...x, ...p } : x)))

  const toRovo = async (prompt?: string, id?: string) => {
    try {
      await platform.openInRovo(prompt)
      if (id) patch(id, { rovo: 'sent' })
    } catch (e) {
      if (id) patch(id, { rovo: 'failed' })
      toast({ tone: 'error', title: 'Couldn’t open Rovo', body: e instanceof Error ? e.message : 'Rovo chat did not open.' })
    }
  }

  // What the conversation is about, so "who owns it?" follows on from the last answer.
  const last = [...msgs].reverse().find((m) => m.answer)?.answer

  const send = async (prompt: string) => {
    const text = prompt.trim()
    if (!text || busy) return
    const id = `${Date.now()}`
    setMsgs((m) => [...m, { id, prompt: text }])
    setInput('')
    setBusy(true)
    if (platform.rovo) void toRovo(text, id)
    try {
      patch(id, { answer: await ask(text, last?.focus) })
    } catch (e) {
      patch(id, { error: e instanceof Error ? e.message : 'Something went wrong.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {open && (
        <section
          role="dialog"
          aria-label="Impact Analyst chat"
          onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
          className={`animate-fade-up fixed right-5 bottom-24 z-[200] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-[0_24px_60px_rgba(15,23,42,0.22)] transition-[width,height] duration-200 ${
            wide ? 'h-[calc(100dvh-140px)] w-[min(720px,calc(100vw-40px))]' : 'h-[min(560px,calc(100dvh-140px))] w-[min(400px,calc(100vw-40px))]'
          }`}
        >
          <header className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-white">
              <Bot size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-semibold text-slate-900">Impact Analyst</p>
              <p className="text-[11px] text-slate-500">{platform.rovo ? 'Also in Rovo' : 'Ask about the work and what delays cost'}</p>
            </div>
            {platform.rovo && (
              <button
                type="button"
                onClick={() => void toRovo()}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50"
                title="Open the Impact Analyst in Rovo"
              >
                Rovo <ExternalLink size={11} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setWide(!wide)}
              aria-label={wide ? 'Make the chat smaller' : 'Make the chat larger'}
              title={wide ? 'Smaller' : 'Larger, with full answers'}
              className="hidden h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 sm:flex"
            >
              {wide ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X size={15} />
            </button>
          </header>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {msgs.length === 0 && (
              <div>
                <p className="text-[13px] leading-relaxed text-slate-600">
                  Ask about delays, decisions, goals, people or what is blocked.
                </p>
                <SuggestionChips prompts={STARTERS} onPick={(s) => void send(s)} className="mt-3 flex-col items-start" />
              </div>
            )}
            {msgs.map((m) => (
              <div key={m.id} className="space-y-2">
                <UserMessage size="sm">{m.prompt}</UserMessage>
                {m.error ? (
                  <p className="text-[12.5px] text-rose-600">{m.error}</p>
                ) : !m.answer ? (
                  <TypingIndicator />
                ) : (
                  <Answer answer={m.answer} full={wide} />
                )}
                {m.answer && m.answer === last && m === msgs[msgs.length - 1] && !busy && (
                  <SuggestionChips size="sm" prompts={m.answer.suggestions ?? []} onPick={(s) => void send(s)} />
                )}
                {m.rovo === 'sent' && <p className="text-[11px] text-emerald-700">Also sent to the Rovo Impact Analyst. Its reply is in the Rovo panel.</p>}
                {m.rovo === 'failed' && (
                  <button type="button" onClick={() => void toRovo(m.prompt, m.id)} className="text-[11px] font-medium text-rose-600 hover:underline">
                    Rovo didn’t open. Try again
                  </button>
                )}
              </div>
            ))}
            <div ref={end} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              void send(input)
            }}
            className="flex items-center gap-2 border-t border-slate-100 p-2.5"
          >
            <label htmlFor="agent-bubble-input" className="sr-only">
              Ask the Impact Analyst
            </label>
            <input
              id="agent-bubble-input"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything…"
              className="h-9 flex-1 rounded-xl bg-slate-50 px-3 text-[13px] text-slate-800 outline-none placeholder:text-slate-400 focus:bg-surface focus:ring-2 focus:ring-emerald-100"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Send"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white transition hover:bg-emerald-700 disabled:opacity-40"
            >
              <ArrowUp size={16} />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? 'Close the Impact Analyst' : 'Ask the Impact Analyst'}
        title={open ? undefined : 'Ask the Impact Analyst'}
        className="fixed right-5 bottom-5 z-[200] flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-[0_10px_30px_rgba(5,150,105,0.4)] transition hover:scale-105 hover:bg-emerald-700 focus-visible:ring-4 focus-visible:ring-emerald-200 focus-visible:outline-none"
      >
        {open ? <X size={22} /> : <Bot size={24} />}
      </button>
    </>
  )
}

const SOURCE_ICON = { jira: Ticket, confluence: BookOpen, goal: Flag }

function Answer({ answer, full }: { answer: AskAnswer; full: boolean }) {
  return (
    <div className="space-y-2 rounded-2xl rounded-bl-md border border-slate-200 bg-surface px-3 py-2.5">
      {answer.paragraphs.map((p, i) => (
        <p key={i} className="text-[12.5px] leading-relaxed text-slate-700">
          {p}
        </p>
      ))}
      <AnswerBlocks answer={answer} compact={!full} />
      {answer.kind !== 'chat' && answer.sources.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-2">
          <span className="text-[11px] text-slate-400">Sources</span>
          {answer.sources.map((src) => {
            const Icon = SOURCE_ICON[src.kind]
            return (
              <Link
                key={`${src.kind}-${src.href}-${src.label}`}
                to={src.href}
                className="inline-flex max-w-full items-center gap-1 rounded-full bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
              >
                <Icon size={10} className="shrink-0" />
                <span className="truncate">{src.label}</span>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
