import { OrgMapWorkspace } from '../components/IntelligenceMap/OrgMapWorkspace'
import { DashboardsSubNav } from '../components/shell/PageFrame'

/** Impact Map (index of the Dashboards area). Visual design unchanged; chrome comes from AppShell. */
export function DashboardPage() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <DashboardsSubNav />
      <main id="main" tabIndex={-1} className="min-h-0 flex-1 outline-none">
        <OrgMapWorkspace variant="fullscreen" />
      </main>
    </div>
  )
}
