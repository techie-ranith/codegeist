import { Suspense, lazy } from 'react'
import { HashRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { IS_FORGE, HOME_ROUTE } from './lib/platform'
import { AppStateProvider, useAppState } from './state/AppState'
import { ToastProvider } from './components/ui/Toast'
import { PlatformProvider, usePlatform } from './forge/Platform'
import { PageSkeleton } from './components/ui/States'

// App routes are code-split so the public landing page stays light.
// Guarded so the marketing bundle is dead-code-eliminated from the Forge build.
// `import.meta.env.MODE` is inlined by Vite, so the forge build drops this import entirely.
const LandingPage =
  import.meta.env.MODE === 'forge'
    ? (() => null)
    : lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })))
const IssueImpactPanel = lazy(() => import('./forge/IssueImpactPanel').then((m) => ({ default: m.IssueImpactPanel })))
const AppShell = lazy(() => import('./components/shell/AppShell').then((m) => ({ default: m.AppShell })))
const OverviewPage = lazy(() => import('./pages/OverviewPage').then((m) => ({ default: m.OverviewPage })))
const AnalysisLayout = lazy(() => import('./pages/AnalysisLayout').then((m) => ({ default: m.AnalysisLayout })))
const BoardsPage = lazy(() => import('./pages/BoardsPage').then((m) => ({ default: m.BoardsPage })))
const SimulatorPage = lazy(() => import('./pages/SimulatorPage').then((m) => ({ default: m.SimulatorPage })))
const ExplorePage = lazy(() => import('./pages/ExplorePage').then((m) => ({ default: m.ExplorePage })))
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })))
const ReportViewPage = lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportViewPage })))
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })))
const MissionControlPage = lazy(() => import('./pages/dashboards/MissionControlPage').then((m) => ({ default: m.MissionControlPage })))
const DecisionsPage = lazy(() => import('./pages/dashboards/DecisionsPage').then((m) => ({ default: m.DecisionsPage })))
const DecisionDetailPage = lazy(() => import('./pages/dashboards/DecisionDetailPage').then((m) => ({ default: m.DecisionDetailPage })))
const ImpactChainPage = lazy(() => import('./pages/dashboards/ImpactChainPage').then((m) => ({ default: m.ImpactChainPage })))

function ShellFallback() {
  return <div className="h-dvh bg-canvas" aria-busy="true" />
}

function PageFallback() {
  return (
    <div className="p-6">
      <PageSkeleton />
    </div>
  )
}

/** Opens on the viewer's landing page (the overview). */
function PersonaLanding() {
  const { personaConfig } = useAppState()
  return <Navigate to={personaConfig.landing} replace />
}

/** Keeps the shell visible while a lazily loaded page arrives. */
function PageSuspense() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Outlet />
    </Suspense>
  )
}

export default function App() {
  return (
    <PlatformProvider>
      <HashRouter>
        <AppStateProvider>
          <ToastProvider>
            <Mounted />
          </ToastProvider>
        </AppStateProvider>
      </HashRouter>
    </PlatformProvider>
  )
}

/** The Jira issue panel gets a compact view of one issue; every other mount gets the full app. */
function Mounted() {
  const { mount } = usePlatform()
  if (mount.type === 'jira:issuePanel') {
    return (
      <Suspense fallback={<PageFallback />}>
        <IssueImpactPanel issueKey={mount.issueKey} />
      </Suspense>
    )
  }
  return (
          <Routes>
            {/* Public marketing page (web build only) */}
            {IS_FORGE ? (
              <Route path="/" element={<PersonaLanding />} />
            ) : (
              <Route path="/" element={<Suspense fallback={<ShellFallback />}><LandingPage /></Suspense>} />
            )}
            {/* Product */}
            <Route
              element={
                <Suspense fallback={<ShellFallback />}>
                  <AppShell />
                </Suspense>
              }
            >
              <Route element={<PageSuspense />}>
                <Route path="/home" element={<OverviewPage />} />
                <Route path="/boards" element={<BoardsPage />} />
                {/* Analysis: one page, one tab per route */}
                <Route element={<AnalysisLayout />}>
                  <Route path="/dashboards/decisions" element={<DecisionsPage />} />
                  <Route path="/dashboards/decisions/:id" element={<DecisionDetailPage />} />
                  <Route path="/dashboards/mission-control" element={<MissionControlPage />} />
                  <Route path="/simulator" element={<SimulatorPage />} />
                  <Route path="/dashboards/impact-chain" element={<ImpactChainPage />} />
                </Route>
                <Route path="/explore" element={<ExplorePage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/reports/:id" element={<ReportViewPage />} />
                <Route path="/admin" element={<AdminPage />} />
                {/* Retired pages: the brief and map are part of the overview; Ask is the agent bubble. */}
                <Route path="/overview" element={<Navigate to="/home" replace />} />
                <Route path="/brief" element={<Navigate to="/home" replace />} />
                <Route path="/dashboard" element={<Navigate to="/home#map" replace />} />
                <Route path="/dashboards" element={<Navigate to="/dashboards/decisions" replace />} />
                <Route path="/ask" element={<Navigate to="/home" replace />} />
              </Route>
            </Route>
            <Route path="*" element={IS_FORGE ? <PersonaLanding /> : <Navigate to={HOME_ROUTE} replace />} />
          </Routes>
  )
}
