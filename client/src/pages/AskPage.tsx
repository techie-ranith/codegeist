import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowUp, BookOpen, Bot, Flag, Play, Ticket } from 'lucide-react'
import { PageFrame } from '../components/shell/PageFrame'
import { AiTag, Button, Card, IllustrativeNote, Money, Pill, useToast } from '../components/ui'
import { usePlatform } from '../forge/Platform'
import { FlowGraph } from '../components/graph/FlowGraph'
import { simulationFlow } from '../components/shared/impactGraph'
import { SUGGESTED_PROMPTS, ask, type AskAnswer, type AskSource } from '../services/explain'
import { usd } from '../lib/format'
import { Link } from 'react-router-dom'

/** Whether the question was also handed to the Rovo Impact Analyst, and how that went. */
type RovoStatus = 'sending' | 'sent' | 'failed'
type Turn = { id: string; prompt: string; answer?: AskAnswer; error?: string; rovo?: RovoStatus }

const SOURCE_ICON = { jira: Ticket, confluence: BookOpen, goal: Flag }

const ROVO_PREF_KEY = 'impactmesh:ask-via-rovo'

function readRovoPref(): boolean {
  try {
    return localStorage.getItem(ROVO_PREF_KEY) !== 'false'
  } catch {
    return true
  }
}

function writeRovoPref(on: boolean) {
  try {
    localStorage.setItem(ROVO_PREF_KEY, String(on))
  } catch {
    /* storage unavailable: the choice lasts for this session */
  }
}

export function AskPage() {
  const platform = usePlatform()
  const toast = useToast()
  const [params] = useSearchParams()
  const [turns, setTurns] = useState<Turn[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [viaRovoPref, setViaRovoPref] = useState(readRovoPref)
  const end = useRef<HTMLDivElement>(null)
  // Rovo is connected when the site has it enabled; the user can still opt out per browser.
  const viaRovo = platform.rovo && viaRovoPref

  const setTurn = (id: string, patch: Partial<Turn>) => setTurns((t) => t.map((x) => (x.id === id ? { ...x, ...patch } : x)))

  const openAnalyst = async (prompt?: string, turnId?: string) => {
    if (turnId) setTurn(turnId, { rovo: 'sending' })
    try {
      await platform.openInRovo(prompt)
      if (turnId) setTurn(turnId, { rovo: 'sent' })
    } catch (e) {
      if (turnId) setTurn(turnId, { rovo: 'failed' })
      toast({
        tone: 'error',
        title: 'Couldn’t open the Rovo Impact Analyst',
        body: e instanceof Error ? e.message : 'Rovo chat did not open. The answer below is unaffected.',
      })
    }
  }

  const send = async (prompt: string) => {
    const text = prompt.trim()
    if (!text || busy) return
    const id = `${Date.now()}`
    setTurns((t) => [...t, { id, prompt: text }])
    setInput('')
    setBusy(true)
    // Hand the question to the Rovo agent alongside the in-page answer. Both use the
    // same deterministic engine, so the agent's figures match the card below.
    if (viaRovo) void openAnalyst(text, id)
    try {
      const answer = await ask(text)
      setTurns((t) => t.map((x) => (x.id === id ? { ...x, answer } : x)))
    } catch (e) {
      setTurns((t) => t.map((x) => (x.id === id ? { ...x, error: e instanceof Error ? e.message : 'Something went wrong' } : x)))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    const q = params.get('q')
    if (q) send(q)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [turns])

  return (
    <PageFrame>
      <div className="mx-auto flex min-h-full max-w-[860px] flex-col p-6">
        <div className="mb-4 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-sm">
            <Bot size={20} />
          </span>
          <div>
            <h1 className="text-[20px] font-semibold tracking-tight text-slate-900">Ask ImpactMesh</h1>
            <p className="text-[12px] text-slate-500">Numbers and wording from the ImpactMesh engine · no AI guesses</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {platform.rovo ? (
              <>
                <AiTag label="Connected to Rovo" />
                <Button
                  size="xs"
                  icon={<Bot size={11} />}
                  title="Open the ImpactMesh Impact Analyst agent in Rovo chat"
                  onClick={() => void openAnalyst()}
                >
                  Open Impact Analyst
                </Button>
              </>
            ) : (
              <AiTag
                label={platform.forge ? 'Rovo isn’t enabled on this site' : 'Rovo-style · demo'}
              />
            )}
          </div>
        </div>

        <div className="flex-1 space-y-5" aria-live="polite">
          {turns.length === 0 && (
            <Card className="text-center">
              <p className="text-[13.5px] font-medium text-slate-800">What do you want to know?</p>
              <p className="mt-1 text-xs text-slate-500">Ask about dependencies, stalled decisions, goals or what a delay costs.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {SUGGESTED_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => send(p)}
                    className="rounded-full border border-slate-200 bg-surface px-3 py-1.5 text-[12px] text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </Card>
          )}
          {turns.map((t) => (
            <div key={t.id} className="space-y-3">
              <div className="flex justify-end">
                <p className="max-w-[80%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-[13px] text-white">{t.prompt}</p>
              </div>
              {t.rovo && <RovoLine status={t.rovo} onRetry={() => void openAnalyst(t.prompt, t.id)} />}
              {t.error ? (
                <Card className="border-rose-200 text-[13px] text-rose-600">{t.error}</Card>
              ) : t.answer ? (
                <AnswerCard answer={t.answer} sentToRovo={t.rovo === 'sent'} onRovo={() => void openAnalyst(t.answer!.prompt, t.id)} />
              ) : (
                <Card className="flex items-center gap-2 text-[12.5px] text-slate-500">
                  <span className="flex gap-1" aria-hidden>
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400 [animation-delay:120ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400 [animation-delay:240ms]" />
                  </span>
                  Tracing Jira, Confluence and Goals…
                </Card>
              )}
            </div>
          ))}
          <div ref={end} />
        </div>

        <form
          className="sticky bottom-0 mt-5 bg-gradient-to-t from-canvas via-canvas pt-3 pb-1"
          onSubmit={(e) => {
            e.preventDefault()
            send(input)
          }}
        >
          {turns.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {SUGGESTED_PROMPTS.slice(0, 3).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => send(p)}
                  disabled={busy}
                  className="rounded-full border border-slate-200 bg-surface px-2.5 py-1 text-[11px] text-slate-600 hover:border-emerald-300 disabled:opacity-50"
                >
                  {p}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-surface p-1.5 pl-4 shadow-[0_8px_24px_rgba(15,23,42,0.06)] focus-within:border-emerald-300">
            <label htmlFor="ask-input" className="sr-only">
              Ask a question
            </label>
            <input
              id="ask-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything, e.g. How are we doing? · What is Sam working on? · What is blocked? · What if PLAT-101 slips 10 days?"
              className="h-9 flex-1 bg-transparent text-[13.5px] text-slate-800 outline-none placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Send question"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white transition hover:bg-emerald-700 disabled:opacity-40"
            >
              <ArrowUp size={16} />
            </button>
          </div>
          {platform.rovo && (
            <label className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-slate-600">
              <input
                type="checkbox"
                checked={viaRovoPref}
                onChange={(e) => {
                  setViaRovoPref(e.target.checked)
                  writeRovoPref(e.target.checked)
                }}
                className="h-3.5 w-3.5 accent-emerald-600"
              />
              Also ask the ImpactMesh Impact Analyst in Rovo chat
            </label>
          )}
          <p className="mt-1.5 text-center text-[10.5px] text-slate-400">
            {platform.forge
              ? 'Answers are assembled from your workspace. Every $ figure comes from the deterministic engine and has a formula.'
              : 'Answers come from the deterministic engine: every $ figure has a formula. Name an epic, decision, ticket or person for a focused answer.'}
          </p>
        </form>
      </div>
    </PageFrame>
  )
}

function RovoLine({ status, onRetry }: { status: RovoStatus; onRetry: () => void }) {
  return (
    <p className="flex items-center justify-end gap-1.5 text-[11px] text-slate-500">
      <Bot size={11} className={status === 'failed' ? 'text-rose-500' : 'text-emerald-500'} />
      {status === 'sending' && 'Sending to the Rovo Impact Analyst…'}
      {status === 'sent' && 'Sent to the Rovo Impact Analyst. Its reply is in the Rovo chat panel.'}
      {status === 'failed' && (
        <>
          <span className="text-rose-600">Rovo chat didn’t open.</span>
          <button type="button" onClick={onRetry} className="font-medium text-emerald-700 hover:underline">
            Try again
          </button>
        </>
      )}
    </p>
  )
}

function AnswerCard({ answer, sentToRovo, onRovo }: { answer: AskAnswer; sentToRovo: boolean; onRovo: () => void }) {
  const platform = usePlatform()
  // Mini-graph shows the first two hops; the full cascade lives in the Simulator.
  const flow = useMemo(() => {
    if (!answer.sim) return null
    const r = answer.sim.result
    const near = r.affected.filter((a) => a.depth <= 2)
    return simulationFlow(
      {
        ...r,
        affected: near,
        absorbed: r.absorbed.filter((a) => a.depth <= 2),
        pathEdgeIds: near.flatMap((a) => (a.viaEdgeId ? [a.viaEdgeId] : [])),
      },
      { runId: answer.id, size: 'sm' },
    )
  }, [answer])
  return (
    <Card className="animate-fade-up">
      <div className="mb-2 flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500 text-white">
          <Bot size={13} />
        </span>
        <span className="text-[12px] font-semibold text-slate-800">ImpactMesh</span>
        <span className="text-[10.5px] text-slate-400">Numbers and wording from the ImpactMesh engine · no AI guesses</span>
      </div>
      <div className="space-y-2 text-[13.5px] leading-relaxed text-slate-700">
        {answer.paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>

      {answer.sim && (
        <div className="mt-4 grid gap-3 md:grid-cols-[1.5fr_1fr]">
          <div className="h-[220px] overflow-hidden rounded-xl border border-slate-200 bg-canvas">
            {flow && <FlowGraph nodes={flow.nodes} edges={flow.edges} controls={false} ariaLabel="Cascade mini-graph" fitKey={answer.id} fitPadding={0.1} />}
          </div>
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="text-[11px] text-slate-500">Exposure · {answer.sim.days}-day slip</p>
            <Money value={answer.sim.result.totals.total} calculations={answer.sim.result.calculations} size="xl" />
            <ul className="mt-2 space-y-1 font-mono text-[11px] text-slate-600">
              {answer.sim.result.calculations
                .filter((c) => c.category !== 'gross-profit')
                .map((c) => (
                  <li key={c.id}>{c.expression}</li>
                ))}
            </ul>
            <p className="mt-2 text-[11px] text-slate-500">
              {answer.sim.result.affected.length - 1} downstream · {answer.sim.result.confidence.confirmedPct}% confirmed links
            </p>
            <IllustrativeNote className="mt-1" />
          </div>
        </div>
      )}

      {answer.list && (
        <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {answer.list.map((l) => (
            <li key={l.label}>
              <Link to={l.href} className="flex items-center gap-3 px-3 py-2 hover:bg-slate-50">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-medium text-slate-800">{l.label}</span>
                  <span className="block text-[11px] text-slate-500">{l.meta}</span>
                </span>
                {l.value && <span className="font-mono text-[12px] text-slate-700">{l.value}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        {answer.sources.map((s) => (
          <SourceChip key={`${s.kind}-${s.label}`} s={s} />
        ))}
        {platform.rovo && (
          <Button
            size="xs"
            icon={<Bot size={11} />}
            className="ml-auto"
            title="Ask the ImpactMesh Impact Analyst agent in Rovo chat. It uses the same engine, so the figures match."
            onClick={onRovo}
          >
            {sentToRovo ? 'Ask again in Rovo' : 'Continue in Rovo'}
          </Button>
        )}
        {answer.simulatorHref && (
          <Button size="xs" variant="primary" to={answer.simulatorHref} icon={<Play size={11} />} className={platform.rovo ? '' : 'ml-auto'}>
            Open in Simulator
          </Button>
        )}
      </div>
      {answer.sim && answer.sim.result.confidence.inferred > 0 && (
        <p className="mt-2 text-[11px] text-slate-500">
          <Pill tone="ai">AI-inferred</Pill> {answer.sim.result.confidence.inferred} link(s) on this path are unconfirmed. Total with only confirmed links may be lower than{' '}
          {usd(answer.sim.result.totals.total)}.
        </p>
      )}
    </Card>
  )
}

function SourceChip({ s }: { s: AskSource }) {
  const Icon = SOURCE_ICON[s.kind]
  return (
    <Link
      to={s.href}
      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-surface px-2 py-0.5 text-[11px] text-slate-600 hover:border-blue-200 hover:text-blue-600"
    >
      <Icon size={11} className={s.kind === 'jira' ? 'text-blue-400' : s.kind === 'confluence' ? 'text-blue-500' : 'text-emerald-500'} />
      {s.label}
    </Link>
  )
}
