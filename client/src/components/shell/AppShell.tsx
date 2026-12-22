import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { TopBar } from './TopBar'
import { LeftRail } from './LeftRail'
import { CommandPalette } from './CommandPalette'
import { AgentBubble } from './AgentBubble'
import { GuidePanel } from '../../guide/GuidePanel'

const TITLES: [RegExp, string][] = [
  [/^\/home/, 'Home'],
  [/^\/boards/, 'Boards'],
  [/^\/dashboard$/, 'Impact Map'],
  [/^\/dashboards\/mission-control/, 'MissionControl'],
  [/^\/dashboards\/decisions/, 'DecisionOS'],
  [/^\/dashboards\/impact-chain/, 'ImpactChain'],
  [/^\/simulator/, 'Impact Simulator'],
  [/^\/ask/, 'Ask'],
  [/^\/explore/, 'Explore'],
  [/^\/reports/, 'Reports'],
  [/^\/admin/, 'Admin'],
]

/** Shared chrome for every app route: top bar, left rail, ⌘K palette. */
export function AppShell() {
  const { pathname } = useLocation()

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
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <LeftRail />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <Outlet />
        </div>
      </div>
      <CommandPalette />
      <GuidePanel />
      <AgentBubble />
    </div>
  )
}
