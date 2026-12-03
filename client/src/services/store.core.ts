/**
 * Workspace state container — pure, no React, no browser APIs.
 *
 * This is the single source of mutable app data. It runs in two places:
 *  - the browser, where it is hydrated from the Forge `snapshot.get` resolver
 *    (or left on the seed fixtures for the standalone web demo);
 *  - the Forge resolver bundle, which hydrates it from Forge Storage per
 *    invocation and runs the same service functions the UI runs. That is what
 *    keeps a Rovo answer and the on-screen figure identical by construction.
 *
 * Mutations bump `version`, which is what `useStoreVersion()` and the memoised
 * graph snapshot key off.
 */
import { DECISIONS } from '../data/decisions'
import { FINANCIAL_PROFILES } from '../data/financials'
import { ISSUES } from '../data/issues'
import { RELATIONSHIPS } from '../data/relationships'
import { ACTIVITY, DEFAULT_RULES, REPORTS } from '../data/workspace'
import type { ActivityItem, Decision, FinancialProfile, Issue, Relationship, Report, Rules } from '../data/types'

export type CreatedJiraIssue = {
  key: string
  issueType: string
  summary: string
  assigneeId: string
  links: { type: string; key: string }[]
  createdAt: string
  /** Browse URL of the real issue, when created through Jira. */
  url?: string
  /** What the server adjusted (fallback project, skipped links …), for the confirmation toast. */
  notes?: string[]
}

export type MockState = {
  relationships: Relationship[]
  profiles: FinancialProfile[]
  rules: Rules
  reports: Report[]
  decisions: Decision[]
  issues: Issue[]
  activity: ActivityItem[]
  created: CreatedJiraIssue[]
}

/** Alias that reads better outside the mock-era code. */
export type WorkspaceState = MockState

const clone = <T>(v: T): T => structuredClone(v)

/** A fresh copy of the seeded demo workspace. */
export function seedState(): MockState {
  return {
    relationships: clone(RELATIONSHIPS),
    profiles: clone(FINANCIAL_PROFILES),
    rules: clone(DEFAULT_RULES),
    reports: clone(REPORTS),
    decisions: clone(DECISIONS),
    issues: clone(ISSUES),
    activity: clone(ACTIVITY),
    created: [],
  }
}

let state: MockState = seedState()
let version = 0
const listeners = new Set<() => void>()

function emit() {
  version += 1
  listeners.forEach((l) => l())
}

export function getState(): MockState {
  return state
}

export function getVersion(): number {
  return version
}

export function update(fn: (s: MockState) => MockState) {
  state = fn(state)
  emit()
}

/** Replaces the whole workspace (boot, rollback, or a fresh server invocation). */
export function replaceState(next: MockState) {
  state = clone(next)
  emit()
}

/** Merges an authoritative partial state returned by a write resolver. */
export function hydrate(patch: Partial<MockState>) {
  state = { ...state, ...clone(patch) }
  emit()
}

/** Signals that something outside `state` changed (e.g. the org was swapped). */
export function touch() {
  emit()
}

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
