import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { TopBar } from './TopBar'
import { DataBanner } from './DataBanner'
import { Sidebar } from './Sidebar'
import { AgentBubble } from './AgentBubble'
import { GuidePanel } from '../../guide/GuidePanel'

const TITLES: [RegExp, string][] = [
  [/^\/home/, 'Overview'],
  [/^\/boards/, 'Work'],
  [/^\/dashboards\/mission-control/, 'Dependencies'],
  [/^\/dashboards\/decisions/, 'Decisions'],
  [/^\/dashboards\/impact-chain/, 'Value chain'],
  [/^\/simulator/, 'What-if'],
  [/^\/explore/, 'Explore'],
  [/^\/reports/, 'Reports'],
  [/^\/admin/, 'Admin'],
]

/** Shared chrome for every app route: the sidebar, and beside it the header (with search) over the page. */
export function AppShell() {
  const { pathname } = useLocation()
  const [navOpen, setNavOpen] = useState(false)
  // The mobile drawer closes once a link in it has been followed.
  useEffect(() => setNavOpen(false), [pathname])

  useEffect(() => {
    const title = TITLES.find(([re]) => re.test(pathname))?.[1]
    document.title = title ? `${title} — ImpactMesh` : 'ImpactMesh'
    document.body.style.overflow = 'hidden'
    document.body.classList.add('im-app')
    return () => {
      document.body.style.overflow = ''
      document.body.classList.remove('im-app')
    }
  }, [pathname])

  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-canvas text-slate-900">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[400] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow"
      >
        Skip to content
      </a>
      <div className="flex min-h-0 flex-1">
        <Sidebar mobileOpen={navOpen} onClose={() => setNavOpen(false)} />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <TopBar onOpenNav={() => setNavOpen(true)} />
          <DataBanner />
          <Outlet />
        </div>
      </div>
      <GuidePanel />
      <AgentBubble />
    </div>
  )
}
