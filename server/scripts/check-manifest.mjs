#!/usr/bin/env node
/**
 * Offline sanity check of manifest.yml wiring, for use before an app is
 * registered (`forge lint` needs a registered app id). Not a replacement for
 * `forge lint`, which also validates the schema and flags missing scopes.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const m = parse(readFileSync(join(root, 'manifest.yml'), 'utf8'))
const index = readFileSync(join(root, 'src', 'index.ts'), 'utf8')
const mods = m.modules
const fns = new Map(mods.function.map((f) => [f.key, f.handler]))
const exported = new Set([...index.matchAll(/export (?:const|async function|function) (\w+)/g)].map((x) => x[1]))
const agent = mods['rovo:agent'][0]
const actionKeys = new Set(mods.action.map((a) => a.key))

let failed = 0
const check = (label, ok) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`)
  if (!ok) failed++
}

check('every function handler is exported by src/index.ts', [...fns.values()].every((h) => exported.has(h.split('.')[1])))
check('every agent action is defined, and every action is on the agent', agent.actions.length === actionKeys.size && agent.actions.every((a) => actionKeys.has(a)))
check('every action points at a declared function', mods.action.every((a) => fns.has(a.function)))
check('every action input has a title, type and required flag', mods.action.every((a) => Object.values(a.inputs).every((i) => i.title && i.type && typeof i.required === 'boolean')))
check('every action is read-only (GET)', mods.action.every((a) => a.actionVerb === 'GET'))
check('page and panel resolvers are declared', ['jira:globalPage', 'jira:issuePanel', 'confluence:globalPage'].every((k) => mods[k].every((x) => fns.has(x.resolver.function))))
check('the install trigger function is declared', mods.trigger.every((t) => fns.has(t.function)))
let built = true
try {
  readFileSync(join(root, m.resources[0].path, 'index.html'))
  readFileSync(join(root, m.resources[0].path, 'favicon.svg'))
} catch {
  built = false
}
check(`the UI is built into ${m.resources[0].path} (run npm run build:ui)`, built)
check('the app id is registered', !String(m.app.id).includes('REPLACE'))
console.log(`scopes: ${m.permissions.scopes.join(', ')}`)
process.exit(failed ? 1 : 0)
