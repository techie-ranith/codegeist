import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, Info, X, XCircle } from 'lucide-react'

type ToastTone = 'success' | 'info' | 'error'
type Toast = { id: number; title: string; body?: string; tone: ToastTone; action?: { label: string; href: string } }

const ToastContext = createContext<(t: Omit<Toast, 'id'>) => void>(() => {})

export function useToast() {
  return useContext(ToastContext)
}

let seq = 0

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), [])
  const push = useCallback(
    (t: Omit<Toast, 'id'>) => {
      const id = ++seq
      setToasts((ts) => [...ts, { ...t, id }])
      setTimeout(() => dismiss(id), 5000)
    },
    [dismiss],
  )
  const Icon = { success: CheckCircle2, info: Info, error: XCircle }
  const color = { success: 'text-emerald-500', info: 'text-blue-400', error: 'text-rose-500' }

  return (
    <ToastContext.Provider value={push}>
      {children}
      {createPortal(
        <div className="pointer-events-none fixed right-4 bottom-4 z-[300] flex w-[360px] flex-col gap-2" role="status" aria-live="polite">
          {toasts.map((t) => {
            const I = Icon[t.tone]
            return (
              <div
                key={t.id}
                className="animate-toast-in pointer-events-auto flex items-start gap-2.5 rounded-xl border border-slate-200 bg-surface p-3 shadow-[0_12px_32px_rgba(15,23,42,0.14)]"
              >
                <I size={17} className={`mt-0.5 shrink-0 ${color[t.tone]}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-slate-900">{t.title}</p>
                  {t.body && <p className="mt-0.5 text-xs text-slate-500">{t.body}</p>}
                  {t.action && (
                    <a href={t.action.href} className="mt-1 inline-block text-xs font-medium text-emerald-600 hover:underline">
                      {t.action.label}
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => dismiss(t.id)}
                  className="rounded-md p-0.5 text-slate-400 hover:bg-slate-100"
                >
                  <X size={13} />
                </button>
              </div>
            )
          })}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}
