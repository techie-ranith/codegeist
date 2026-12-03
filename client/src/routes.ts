/** Central route table. The marketing landing page stays at "/"; the app Home lives at HOME. */
export const ROUTES = {
  landing: '/',
  home: '/home',
  map: '/dashboard',
  boards: '/boards',
  missionControl: '/dashboards/mission-control',
  decisions: '/dashboards/decisions',
  impactChain: '/dashboards/impact-chain',
  simulator: '/simulator',
  ask: '/ask',
  explore: '/explore',
  reports: '/reports',
  admin: '/admin',
} as const
