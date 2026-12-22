/**
 * Says, on every page, whose data the app is showing — in the Forge app only.
 *
 * - Demo mode: the workspace is sample data. Admins get a way to connect the
 *   site's own Jira and Confluence; everyone else is told who can.
 * - Live mode, read failed: the server fell back to sample data and paused
 *   changes. This says why, and offers a retry and (for admins) the fix.
 * - Live mode, nothing found: the read worked but returned no issues, which
 *   almost always means the wrong project keys or no access to them.
 *
 * The web demo shows nothing: it is a demo by definition.
 */
import { useState, type ReactNode } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { AlertTriangle, Database, RefreshCw, X } from 'lucide-react'
import { Button } from '../ui'
import { usePlatform } from '../../forge/Platform'
import { useWrite } from '../../hooks/useWrite'
import { ROUTES } from '../../routes'

const DISMISS_KEY = 'impactmesh:sample-banner-dismissed'
const CONNECTIONS = `${ROUTES.admin}?tab=connections`

function readDismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

export function DataBanner() {
  const platform = usePlatform()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const run = useWrite()
  const [dismissed, setDismissed] = useState(readDismissed)
  const [retrying, setRetrying] = useState(false)

  const ctx = platform.context
  if (!platform.forge || !ctx) return null

  const admin = platform.can('admin')
  const onConnections = pathname.startsWith(ROUTES.admin) && params.get('tab') === 'connections'
  const fixButton = admin && !onConnections && (
    <Button size="xs" variant="secondary" to={CONNECTIONS}>
      Open Connections
    </Button>
  )

  const retry = async () => {
    setRetrying(true)
    await run(() => platform.refresh(true), { failureTitle: 'Still can’t read live data' })
    setRetrying(false)
  }

  if (ctx.mode === 'live' && ctx.liveError) {
    return (
      <Bar tone="warn" icon={<AlertTriangle size={14} />}>
        <span>
          <strong className="font-semibold">Live data couldn’t be read.</strong> {ctx.liveError} You’re seeing sample data, and changes are paused until
          this is fixed{admin ? '.' : ' — ask a Jira admin to check Admin → Connections.'}
        </span>
        <span className="flex shrink-0 gap-1.5">
          <Button size="xs" variant="ghost" icon={<RefreshCw size={11} className={retrying ? 'animate-spin' : ''} />} onClick={retry} disabled={retrying}>
            Try again
          </Button>
          {fixButton}
        </span>
      </Bar>
    )
  }

  if (ctx.mode === 'live' && ctx.live && ctx.live.issues === 0) {
    return (
      <Bar tone="warn" icon={<AlertTriangle size={14} />}>
        <span>
          <strong className="font-semibold">No Jira issues found.</strong> Live mode is on, but the chosen projects returned nothing you can see. Check the
          project keys{admin ? ' in Connections' : ' with a Jira admin'}.
        </span>
        <span className="flex shrink-0 gap-1.5">{fixButton}</span>
      </Bar>
    )
  }

  if (ctx.mode === 'demo' && !dismissed) {
    const dismiss = () => {
      setDismissed(true)
      try {
        sessionStorage.setItem(DISMISS_KEY, '1')
      } catch {
        /* storage blocked: dismissed for this page view only */
      }
    }
    return (
      <Bar tone="info" icon={<Database size={14} />}>
        <span>
          <strong className="font-semibold">Sample data.</strong> You’re exploring a demo workspace, the Online Shop’s New Year Sale. Nothing here comes
          from this site{admin ? '.' : ' — a Jira admin can connect its Jira and Confluence.'}
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {admin && !onConnections && (
            <Button size="xs" variant="primary" to={CONNECTIONS}>
              Connect your data
            </Button>
          )}
          <button
            type="button"
            onClick={dismiss}
            aria-label="Hide until next visit"
            title="Hide until next visit"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-sky-700 hover:bg-sky-100"
          >
            <X size={13} />
          </button>
        </span>
      </Bar>
    )
  }

  return null
}

function Bar({ tone, icon, children }: { tone: 'info' | 'warn'; icon: ReactNode; children: ReactNode }) {
  const cls = tone === 'warn' ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-sky-200 bg-sky-50 text-sky-800'
  return (
    <div
      role={tone === 'warn' ? 'alert' : 'status'}
      className={`mx-3 mb-1 flex shrink-0 items-center gap-2.5 rounded-xl border px-3 py-2 text-[12px] sm:mx-5 ${cls}`}
    >
      <span className="shrink-0">{icon}</span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">{children}</div>
    </div>
  )
}
