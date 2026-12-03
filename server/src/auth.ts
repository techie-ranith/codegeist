/**
 * Who is calling, and what may they do.
 *
 * The policy is the PERMISSIONS matrix in client/src/state/personas.ts — the same
 * table AdminPage displays — so there is one copy of it. The UI hides controls a
 * user lacks, but this is where it is actually enforced: every write resolver
 * calls requireCapability() before touching anything.
 *
 * A real Atlassian account gets its role, in order, from:
 *   1. an explicit assignment (Admin → Roles),
 *   2. membership of a group mapped to a role (config.groupRoles),
 *   3. being a Jira administrator → PMO,
 *   4. otherwise `viewer` (read-only: view exposure, run simulations).
 * Jira administrators are also app admins (seed, config, role assignment).
 */
import type { Persona } from './shared/data/types'
import { capabilitiesFor, isPersona, type CapabilityKey, type Role } from './shared/state/personas'
import type { AppConfig } from './config'
import { badRequest, forbidden } from './errors'
import type { JiraClient } from './product/jira'
import { K } from './storage/keys'
import type { KV } from './storage/kv'

export type RoleSource = 'assigned' | 'group' | 'site-admin' | 'default'

export type Actor = {
  accountId: string
  name: string
  role: Role
  admin: boolean
  roleSource: RoleSource
  capabilities: CapabilityKey[]
}

export type RoleAssignments = Record<string, Persona>

export async function resolveActor(
  accountId: string | undefined,
  deps: { kv: KV; jira: JiraClient; config: AppConfig; log?: (msg: string, e?: unknown) => void },
): Promise<Actor> {
  if (!accountId) throw forbidden('ImpactMesh needs a signed-in Atlassian user for this.')
  const log = deps.log ?? (() => {})

  const [roles, me, admin] = await Promise.all([
    deps.kv.get<RoleAssignments>(K.roles),
    deps.jira.myself().catch((e) => {
      log('myself lookup failed', e)
      return { accountId, displayName: 'Atlassian user' }
    }),
    // Not every user may read permissions; failure just means "not an admin".
    deps.jira.hasGlobalPermission('ADMINISTER').catch((e) => {
      log('admin check failed', e)
      return false
    }),
  ])

  let role: Role = 'viewer'
  let roleSource: RoleSource = 'default'
  const assigned = roles?.[accountId]
  if (isPersona(assigned)) {
    role = assigned
    roleSource = 'assigned'
  } else if (Object.keys(deps.config.groupRoles).length) {
    // Listing groups needs "Browse users and groups"; without it we fall through.
    const groups = await deps.jira.userGroups(accountId).catch((e) => {
      log('group lookup failed', e)
      return [] as string[]
    })
    const hit = groups.map((g) => deps.config.groupRoles[g]).find(isPersona)
    if (hit) {
      role = hit
      roleSource = 'group'
    }
  }
  if (roleSource === 'default' && admin) {
    role = 'pmo'
    roleSource = 'site-admin'
  }

  return { accountId, name: me.displayName, role, admin, roleSource, capabilities: capabilitiesFor(role, admin) }
}

export function can(actor: Actor, cap: CapabilityKey): boolean {
  return actor.capabilities.includes(cap)
}

const DESCRIBE: Record<CapabilityKey, string> = {
  'financials.view': 'view financial exposure',
  'financials.edit': 'edit financial inputs',
  'relationships.review': 'review AI-inferred relationships',
  'jira.write': 'approve Jira write-back',
  'reports.publish': 'publish reports to Confluence',
  'rules.edit': 'change rules and thresholds',
  'simulator.run': 'run the Impact Simulator',
  admin: 'administer ImpactMesh',
}

export function requireCapability(actor: Actor, cap: CapabilityKey) {
  if (!can(actor, cap)) {
    const who = actor.role === 'viewer' ? 'a viewer' : `the ${actor.role.toUpperCase()} role`
    throw forbidden(`You need permission to ${DESCRIBE[cap]}; ${who} doesn't have it. Ask an ImpactMesh admin to assign you a role.`)
  }
}

export async function setRole(kv: KV, accountId: string, role: Persona | null): Promise<RoleAssignments> {
  if (!/^[A-Za-z0-9:\-]{6,128}$/.test(accountId)) throw badRequest('That is not a valid Atlassian account id.')
  const roles = { ...((await kv.get<RoleAssignments>(K.roles)) ?? {}) }
  if (role === null) delete roles[accountId]
  else roles[accountId] = role
  await kv.set(K.roles, roles)
  return roles
}
