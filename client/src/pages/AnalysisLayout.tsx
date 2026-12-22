import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { GitBranch, Layers, Play, Gavel, type LucideIcon } from 'lucide-react'
import { NestedPage } from '../components/shell/PageFrame'
import { ANALYSIS_TABS } from '../routes'

const ICON: Record<(typeof ANALYSIS_TABS)[number]['label'], LucideIcon> = {
  Decisions: Gavel,
  Dependencies: Layers,
  'What-if': Play,
  'Value chain': GitBranch,
}

const BLURB: Record<(typeof ANALYSIS_TABS)[number]['label'], string> = {
  Decisions: 'Approved decisions, which have stalled, and what each delay is holding back.',
  Dependencies: 'What blocks what across teams, and where the critical path is at risk.',
  'What-if': 'Pick something late and see what slips, who is affected, and what it costs.',
  'Value chain': 'How the work rolls up into goals, and the money each link carries.',
}

/**
 * Analysis: decisions, dependencies, what-if and the value chain on one page.
 * Each tab is still its own route, so links and the guided example land on the
 * right view; their headers step down a level under this one.
 */
export function AnalysisLayout() {
  const { pathname } = useLocation()
  const current = ANALYSIS_TABS.find((t) => pathname.startsWith(t.to)) ?? ANALYSIS_TABS[0]

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 px-6 pt-4 pb-3">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[26px] font-semibold tracking-tight text-slate-900">Analysis</h1>
            <p className="mt-1 text-[13px] text-slate-500">{BLURB[current.label]}</p>
          </div>
          <nav aria-label="Analysis" className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-slate-200 bg-surface p-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            {ANALYSIS_TABS.map((t) => {
              const Icon = ICON[t.label]
              const active = t === current
              return (
                <NavLink
                  key={t.to}
                  to={t.to}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition ${
                    active ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                  }`}
                >
                  <Icon size={13} strokeWidth={2} />
                  {t.label}
                </NavLink>
              )
            })}
          </nav>
        </div>
      </div>
      <NestedPage.Provider value>
        <Outlet />
      </NestedPage.Provider>
    </div>
  )
}
