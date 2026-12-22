import type { Persona } from '../data/types'

export type HomeSection = 'attention' | 'goals' | 'team' | 'activity' | 'map'

export type PersonaConfig = {
  id: Persona
  label: string
  title: string
  personId: string
  /** What this persona sees first. */
  emphasis: string
  /** Where the app opens for this persona. Everyone starts on the overview; `kpiOrder` and `homeOrder` set what leads. */
  landing: '/home'
  kpiOrder: string[]
  homeOrder: HomeSection[]
  insightSort: 'value' | 'severity'
  teamId?: 'platform'
}

export const PERSONAS: Record<Persona, PersonaConfig> = {
  ceo: {
    id: 'ceo',
    label: 'CEO',
    title: 'Chief Executive',
    personId: 'grace',
    emphasis: 'Goals and outcomes first',
    landing: '/home',
    kpiOrder: ['value-at-risk', 'on-track', 'decisions-stalled', 'critical-blocked', 'over-capacity'],
    homeOrder: ['goals', 'attention', 'map', 'activity'],
    insightSort: 'severity',
  },
  cfo: {
    id: 'cfo',
    label: 'CFO',
    title: 'Chief Financial Officer',
    personId: 'nina',
    emphasis: '$ exposure first',
    landing: '/home',
    kpiOrder: ['value-at-risk', 'decisions-stalled', 'on-track', 'critical-blocked', 'over-capacity'],
    homeOrder: ['attention', 'goals', 'activity', 'map'],
    insightSort: 'value',
  },
  cto: {
    id: 'cto',
    label: 'CTO',
    title: 'Chief Technology Officer',
    personId: 'dinesh',
    emphasis: 'Dependencies and critical path first',
    landing: '/home',
    kpiOrder: ['critical-blocked', 'over-capacity', 'value-at-risk', 'decisions-stalled', 'on-track'],
    homeOrder: ['attention', 'map', 'goals', 'activity'],
    insightSort: 'severity',
  },
  pmo: {
    id: 'pmo',
    label: 'PMO',
    title: 'Program Management Office',
    personId: 'ben',
    emphasis: 'Decisions and delivery status first',
    landing: '/home',
    kpiOrder: ['decisions-stalled', 'critical-blocked', 'on-track', 'value-at-risk', 'over-capacity'],
    homeOrder: ['attention', 'activity', 'goals', 'map'],
    insightSort: 'severity',
  },
  lead: {
    id: 'lead',
    label: 'Team Lead',
    title: 'Online Store team lead',
    personId: 'dinesh',
    emphasis: 'Your team’s tickets and blockers first',
    landing: '/home',
    kpiOrder: ['critical-blocked', 'over-capacity', 'decisions-stalled', 'value-at-risk', 'on-track'],
    homeOrder: ['team', 'attention', 'activity', 'map', 'goals'],
    insightSort: 'severity',
    teamId: 'platform',
  },
}

export const PERSONA_ORDER: Persona[] = ['ceo', 'cfo', 'cto', 'pmo', 'lead']

/**
 * Capability keys are the stable identifiers; `capability` is the display label.
 * This matrix is the single authorization policy: the Forge resolvers import it
 * to enforce writes server-side, and the UI uses it to hide controls a user lacks.
 */
export type CapabilityKey =
  | 'financials.view'
  | 'financials.edit'
  | 'relationships.review'
  | 'jira.write'
  | 'reports.publish'
  | 'rules.edit'
  | 'simulator.run'
  | 'admin'

/** A real user's role. `viewer` is the default for anyone not yet assigned one. */
export type Role = Persona | 'viewer'

export const PERMISSIONS: { key: Exclude<CapabilityKey, 'admin'>; capability: string; personas: Persona[] }[] = [
  { key: 'financials.view', capability: 'View financial exposure', personas: ['ceo', 'cfo', 'cto', 'pmo', 'lead'] },
  { key: 'financials.edit', capability: 'Edit financial inputs', personas: ['cfo'] },
  { key: 'relationships.review', capability: 'Review AI-inferred relationships', personas: ['cto', 'pmo'] },
  { key: 'jira.write', capability: 'Approve Jira write-back', personas: ['ceo', 'cfo', 'cto', 'pmo', 'lead'] },
  { key: 'reports.publish', capability: 'Publish reports to Confluence', personas: ['ceo', 'cfo', 'cto', 'pmo'] },
  { key: 'rules.edit', capability: 'Change rules & thresholds', personas: ['pmo'] },
  { key: 'simulator.run', capability: 'Run Impact Simulator', personas: ['ceo', 'cfo', 'cto', 'pmo', 'lead'] },
]

/** Read-only access: everyone can see exposure and run what-if simulations. */
export const VIEWER_CAPABILITIES: CapabilityKey[] = ['financials.view', 'simulator.run']

export function capabilitiesFor(role: Role, admin = false): CapabilityKey[] {
  const caps: CapabilityKey[] =
    role === 'viewer' ? [...VIEWER_CAPABILITIES] : PERMISSIONS.filter((p) => p.personas.includes(role)).map((p) => p.key)
  if (admin) caps.push('admin')
  return caps
}

export function isPersona(v: unknown): v is Persona {
  return typeof v === 'string' && (PERSONA_ORDER as string[]).includes(v)
}
