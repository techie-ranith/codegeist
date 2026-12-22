import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Compass, Eye, Lightbulb, Minimize2, X } from 'lucide-react'
import { useAppState } from '../state/AppState'
import { useStoreVersion } from '../services/store'
import { STORY, STORY_TITLE } from './story'

/** Floating walkthrough that follows the user across screens. */
export function GuidePanel() {
  useStoreVersion()
  const { guideStep, setGuideStep, guideMinimized, setGuideMinimized, railExpanded } = useAppState()
  const { pathname, search } = useLocation()
  const navigate = useNavigate()

  // Shareable link: any app URL with ?guide=<step number> opens the walkthrough at that step.
  useEffect(() => {
    const n = Number(new URLSearchParams(search).get('guide'))
    if (n >= 1 && n <= STORY.length) setGuideStep(n - 1)
  }, [search, setGuideStep])

  if (guideStep === null) return null

  const step = STORY[Math.min(guideStep, STORY.length - 1)]
  const onScreen = pathname === step.href.split('?')[0]
  const left = railExpanded ? 224 : 64

  const go = (i: number) => {
    setGuideStep(i)
    navigate(STORY[i].href)
  }

  if (guideMinimized) {
    return (
      <button
        type="button"
        onClick={() => setGuideMinimized(false)}
        className="fixed bottom-4 z-[95] inline-flex items-center gap-2 rounded-full bg-ink px-3.5 py-2 text-xs font-medium text-white shadow-lg transition hover:bg-ink-hover"
        style={{ left }}
        aria-label="Open the guided example"
      >
        <Compass size={14} className="text-emerald-400" />
        Guided example · step {guideStep + 1}/{STORY.length}
      </button>
    )
  }

  return (
    <aside
      aria-label="Guided example"
      className="animate-fade-up fixed bottom-4 z-[95] flex max-h-[min(640px,calc(100dvh-80px))] w-[380px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-[0_24px_60px_rgba(15,23,42,0.22)]"
      style={{ left }}
    >
      <div className="flex items-center gap-2 bg-ink px-4 py-2.5 text-white">
        <Compass size={15} className="text-emerald-400" />
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] tracking-[0.14em] text-emerald-300 uppercase">Guided example</p>
          <p className="truncate text-[12.5px] font-semibold">{STORY_TITLE}</p>
        </div>
        <button type="button" aria-label="Minimise guide" onClick={() => setGuideMinimized(true)} className="rounded-md p-1 text-white/70 hover:bg-white/10 hover:text-white">
          <Minimize2 size={13} />
        </button>
        <button type="button" aria-label="Close guide" onClick={() => setGuideStep(null)} className="rounded-md p-1 text-white/70 hover:bg-white/10 hover:text-white">
          <X size={14} />
        </button>
      </div>

      <div className="flex gap-1 px-4 pt-3" role="list" aria-label="Steps">
        {STORY.map((s, i) => (
          <button
            key={s.id}
            type="button"
            role="listitem"
            onClick={() => go(i)}
            aria-label={`Step ${i + 1}: ${s.title}`}
            aria-current={i === guideStep ? 'step' : undefined}
            className={`h-1.5 flex-1 rounded-full transition ${i < guideStep ? 'bg-emerald-300' : i === guideStep ? 'bg-emerald-500' : 'bg-slate-200 hover:bg-slate-300'}`}
          />
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-4">
        <p className="text-[11px] font-medium text-slate-400">
          Step {guideStep + 1} of {STORY.length} · {step.screen}
        </p>
        <h2 className="mt-0.5 text-[15px] font-semibold tracking-tight text-slate-900">{step.title}</h2>

        {step.analogy && (
          <div className="mt-3 flex gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[12.5px] leading-relaxed text-amber-900">
            <Lightbulb size={14} className="mt-0.5 shrink-0 text-amber-500" />
            <span>
              <strong className="font-semibold">In everyday terms: </strong>
              {step.analogy}
            </span>
          </div>
        )}

        <div className="mt-3 space-y-2 text-[13px] leading-relaxed text-slate-700">
          {step.body().map((p, i) => (
            <p key={i} className={p.startsWith('•') ? 'font-mono text-[11.5px] text-slate-600' : ''}>
              {p}
            </p>
          ))}
        </div>

        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
            <Eye size={12} /> Look for
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12px] text-slate-600">
            {step.lookFor.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>

        {!onScreen && (
          <button
            type="button"
            onClick={() => navigate(step.href)}
            className="mt-3 w-full rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
          >
            Take me to {step.screen}
          </button>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5">
        <button
          type="button"
          disabled={guideStep === 0}
          onClick={() => go(guideStep - 1)}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-40"
        >
          <ArrowLeft size={13} /> Back
        </button>
        {guideStep < STORY.length - 1 ? (
          <button
            type="button"
            onClick={() => go(guideStep + 1)}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
          >
            Next: {STORY[guideStep + 1].screen} <ArrowRight size={13} />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setGuideStep(null)}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
          >
            Finish
          </button>
        )}
      </div>
    </aside>
  )
}

/** Button that starts (or resumes) the walkthrough. */
export function StartGuideButton({ variant = 'pill', label = 'Guided example' }: { variant?: 'pill' | 'primary'; label?: string }) {
  const { guideStep, setGuideStep } = useAppState()
  const navigate = useNavigate()
  const start = () => {
    const i = guideStep ?? 0
    setGuideStep(i)
    navigate(STORY[i].href)
  }
  return (
    <button
      type="button"
      onClick={start}
      className={
        variant === 'primary'
          ? 'inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-xs font-medium text-white shadow-sm hover:bg-ink-hover'
          : 'inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100'
      }
    >
      <Compass size={13} />
      {guideStep !== null ? 'Resume example' : label}
    </button>
  )
}
