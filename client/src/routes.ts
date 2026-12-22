/** Central route table. The marketing landing page stays at "/"; the app opens on OVERVIEW. */
export const ROUTES = {
  landing: '/',
  /** The executive brief, the day's overview and the impact map, on one page. */
  home: '/home',
  /** The map is a section of the overview; `?node=` selects a tile and scrolls to it. */
  map: '/home',
  boards: '/boards',
  // Analysis: one page whose tabs are these four routes.
  decisions: '/dashboards/decisions',
  missionControl: '/dashboards/mission-control',
  simulator: '/simulator',
  impactChain: '/dashboards/impact-chain',
  reports: '/reports',
  /** Full search results; the header search is the way in. */
  explore: '/explore',
  admin: '/admin',
} as const

/** Admin sections, in sidebar order. `forgeOnly` sections need a real Atlassian site. */
export const ADMIN_SECTIONS = [
  { tab: 'sources', label: 'Apps' },
  { tab: 'connections', label: 'Connections', forgeOnly: true },
  { tab: 'relationships', label: 'Suggested links' },
  { tab: 'financials', label: 'Money inputs' },
  { tab: 'rules', label: 'Rules' },
  { tab: 'personas', label: 'Roles' },
  { tab: 'privacy', label: 'Privacy' },
] as const

export type AdminTab = (typeof ADMIN_SECTIONS)[number]['tab']

/** The tabs of the Analysis page. */
export const ANALYSIS_TABS = [
  { label: 'Decisions', to: ROUTES.decisions },
  { label: 'Dependencies', to: ROUTES.missionControl },
  { label: 'What-if', to: ROUTES.simulator },
  { label: 'Value chain', to: ROUTES.impactChain },
] as const

export const isAnalysisPath = (pathname: string) => ANALYSIS_TABS.some((t) => pathname.startsWith(t.to))
