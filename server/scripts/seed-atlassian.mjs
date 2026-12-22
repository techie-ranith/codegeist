#!/usr/bin/env node
/**
 * Seeds a real Atlassian Cloud site with the ImpactMesh demo workspace, so the
 * app's live mode (Admin → Connections → Live) has something to read:
 *
 *   Jira        project SALE (the New Year Sale) · 3 epics · 8 tasks · "Blocks" links ·
 *               statuses · due dates (+ Start date / Flagged where the site has them)
 *   Confluence  one space with the 3 decision records (label `decision`) and a
 *               parent page for published reports
 *
 * Data: scripts/atlassian-seed.data.mjs. Everything it creates is labelled
 * `impactmesh-seed`, so re-running skips what exists and --clean removes it.
 *
 * Jira assigns issue numbers itself. By default the script burns the gaps with
 * throwaway placeholders (created, then deleted) so the keys match the demo —
 * SALE-5 really is "Update sale prices in the online store" — which lets live mode attach issues
 * to the demo's curated epics and relationships. That only works in projects
 * whose counter hasn't passed the fixture numbers yet; --no-pad turns it off.
 *
 * This runs on your machine, outside Forge, so it authenticates with your own
 * Atlassian API token (https://id.atlassian.com/manage-profile/security/api-tokens):
 *
 *   ATLASSIAN_SITE=https://your-site.atlassian.net
 *   ATLASSIAN_EMAIL=you@example.com
 *   ATLASSIAN_API_TOKEN=…
 *
 * Usage (from server/):
 *   node --env-file=.seed.env scripts/seed-atlassian.mjs [options]
 *
 *   --dry-run              Read the site and print the plan; change nothing.
 *   --space=KEY            Confluence space for decisions/reports (default IMPACT).
 *   --project=SALE=DEMO    Seed fixture project SALE into Jira project DEMO (repeatable).
 *   --people=people.json   {"leo": "<accountId>", …}; unmapped personas are assigned to you.
 *   --no-pad               Don't burn issue numbers to match the demo keys.
 *   --no-shift             Keep the fixture dates instead of moving them to today.
 *   --clean --yes          Delete every seeded issue and page (projects/space stay).
 */
import { readFileSync } from 'node:fs'
import { DECISIONS, DEMO_TODAY, EPICS, ISSUES, PEOPLE, PROJECTS } from './atlassian-seed.data.mjs'

const SEED_LABEL = 'impactmesh-seed'
const PLACEHOLDER_LABEL = 'impactmesh-seed-placeholder'
const SRC_PREFIX = 'imseed-' // + fixture key, e.g. imseed-SALE-5
const DECISION_LABEL = 'decision' // matches config.decisionLabels' default
const KANBAN_TEMPLATE = 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic'

// ── Options ────────────────────────────────────────────────────────────────

const opts = { dryRun: false, clean: false, yes: false, pad: true, shift: true, space: 'IMPACT', people: null, projectMap: {} }
for (const arg of process.argv.slice(2)) {
  const [flag, ...rest] = arg.split('=')
  const value = rest.join('=')
  if (flag === '--dry-run') opts.dryRun = true
  else if (flag === '--clean') opts.clean = true
  else if (flag === '--yes') opts.yes = true
  else if (flag === '--no-pad') opts.pad = false
  else if (flag === '--no-shift') opts.shift = false
  else if (flag === '--space' && value) opts.space = value
  else if (flag === '--people' && value) opts.people = value
  else if (flag === '--project' && /^[A-Z]+=[A-Z][A-Z0-9_]{1,9}$/.test(value)) {
    const [from, to] = value.split('=')
    opts.projectMap[from] = to
  } else if (flag === '--help' || flag === '-h') {
    console.log(readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0])
    process.exit(0)
  } else fail(`Unknown or malformed option: ${arg} (see --help)`)
}

const SITE = (process.env.ATLASSIAN_SITE ?? '').trim().replace(/\/+$/, '')
const EMAIL = (process.env.ATLASSIAN_EMAIL ?? '').trim()
const TOKEN = (process.env.ATLASSIAN_API_TOKEN ?? '').trim()
if (!/^https:\/\/[a-z0-9-]+\.atlassian\.net$/i.test(SITE)) fail('Set ATLASSIAN_SITE to your site, e.g. https://your-site.atlassian.net')
if (!EMAIL || !TOKEN) fail('Set ATLASSIAN_EMAIL and ATLASSIAN_API_TOKEN (an API token from id.atlassian.com).')
const AUTH = `Basic ${Buffer.from(`${EMAIL}:${TOKEN}`).toString('base64')}`

// ── HTTP ───────────────────────────────────────────────────────────────────

class HttpError extends Error {
  constructor(method, path, status, body) {
    super(`${method} ${path} → ${status}: ${describe(body)}`)
    this.status = status
    this.body = body
  }
}

function describe(body) {
  if (!body || typeof body !== 'object') return String(body ?? '').slice(0, 300)
  const parts = [...(body.errorMessages ?? [])]
  if (body.errors && typeof body.errors === 'object' && !Array.isArray(body.errors)) {
    for (const [k, v] of Object.entries(body.errors)) parts.push(`${k}: ${v}`)
  }
  if (Array.isArray(body.errors)) for (const e of body.errors) parts.push(e?.title ?? e?.message ?? JSON.stringify(e))
  if (body.message) parts.push(body.message)
  return parts.length ? parts.join('; ') : JSON.stringify(body).slice(0, 300)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function http(method, path, body, { allow = [] } = {}) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(SITE + path, {
      method,
      headers: { Authorization: AUTH, Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    if ((res.status === 429 || res.status >= 500) && attempt < 5) {
      const retryAfter = Number(res.headers.get('retry-after'))
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt)
      continue
    }
    const text = await res.text()
    let json
    try {
      json = text ? JSON.parse(text) : undefined
    } catch {
      json = text
    }
    if (res.ok || allow.includes(res.status)) return { status: res.status, body: json }
    if (res.status === 401) fail('Atlassian rejected the credentials (401). Check ATLASSIAN_EMAIL and ATLASSIAN_API_TOKEN.')
    throw new HttpError(method, path, res.status, json)
  }
}

const get = async (path, o) => (await http('GET', path, undefined, o)).body
const post = async (path, body, o) => (await http('POST', path, body, o)).body
const put = async (path, body, o) => (await http('PUT', path, body, o)).body
const del = async (path, o) => (await http('DELETE', path, undefined, o)).body
const enc = encodeURIComponent

/** Runs `fn` over `items`, `n` at a time. */
async function inBatches(items, n, fn) {
  for (let i = 0; i < items.length; i += n) await Promise.all(items.slice(i, i + n).map(fn))
}

// ── Helpers ────────────────────────────────────────────────────────────────

function fail(msg) {
  console.error(`\n✖ ${msg}`)
  process.exit(1)
}
const warnings = []
const warn = (msg) => {
  warnings.push(msg)
  console.warn(`  ! ${msg}`)
}
const step = (msg) => console.log(`\n▸ ${msg}`)

const projectOf = (fixtureKey) => fixtureKey.split('-')[0]
const numberOf = (key) => Number(key.split('-').at(-1))
const realProject = (fixtureProject) => opts.projectMap[fixtureProject] ?? fixtureProject

const todayIso = new Date().toISOString().slice(0, 10)
const SHIFT_DAYS = opts.shift ? Math.round((Date.parse(todayIso) - Date.parse(DEMO_TODAY)) / 86_400_000) : 0
function shift(date) {
  if (!date || !SHIFT_DAYS) return date
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + SHIFT_DAYS)
  return d.toISOString().slice(0, 10)
}

/** fixture key → real Jira key */
const keyMap = new Map()
const real = (fixtureKey) => keyMap.get(fixtureKey) ?? fixtureKey
const resolveRefs = (text) => text.replace(/\{\{([A-Z][A-Z0-9_]*-\d+)\}\}/g, (_, k) => real(k))

const adf = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// ── Jira ───────────────────────────────────────────────────────────────────

async function searchAll(jql, fields) {
  const out = []
  let nextPageToken
  do {
    const page = await post('/rest/api/3/search/jql', { jql, fields, maxResults: 100, ...(nextPageToken ? { nextPageToken } : {}) })
    out.push(...(page?.issues ?? []))
    nextPageToken = page?.isLast === false ? page.nextPageToken : undefined
  } while (nextPageToken)
  return out
}

async function ensureProject(fixture, me) {
  const key = realProject(fixture.key)
  const { status, body } = await http('GET', `/rest/api/3/project/${enc(key)}`, undefined, { allow: [404] })
  if (status === 200) {
    console.log(`  ${key}: exists (${body.name}, ${body.style === 'next-gen' ? 'team-managed' : 'company-managed'})`)
    return { key, created: false }
  }
  if (opts.dryRun) {
    console.log(`  ${key}: would create "${fixture.name}" (company-managed Kanban)`)
    return { key, created: true }
  }
  try {
    await post('/rest/api/3/project', {
      key,
      name: `${fixture.name} (ImpactMesh demo)`,
      projectTypeKey: 'software',
      projectTemplateKey: KANBAN_TEMPLATE,
      leadAccountId: me.accountId,
      assigneeType: 'UNASSIGNED',
      description: 'Seeded by ImpactMesh (server/scripts/seed-atlassian.mjs).',
    })
  } catch (e) {
    fail(
      `Couldn't create Jira project ${key}: ${e.message}\n` +
        `  Creating projects needs Jira admin. Create it yourself, or pass --project=${fixture.key}=<EXISTING_KEY>.`,
    )
  }
  console.log(`  ${key}: created "${fixture.name} (ImpactMesh demo)"`)
  return { key, created: true }
}

async function issueTypesFor(projectKey) {
  const res = await get(`/rest/api/3/issue/createmeta/${enc(projectKey)}/issuetypes?maxResults=100`)
  const types = (res?.issueTypes ?? res?.values ?? []).filter((t) => !t.subtask)
  const byName = new Map(types.map((t) => [t.name.toLowerCase(), t.id]))
  const pick = (name) => byName.get(name.toLowerCase()) ?? byName.get('task') ?? types[0]?.id
  if (!byName.has('epic')) fail(`Project ${projectKey} has no Epic issue type; ImpactMesh groups work by epic.`)
  return { pick, has: (name) => byName.has(name.toLowerCase()) }
}

/** Seeded issues already on the site, by fixture key (from the imseed-<KEY> label). */
async function existingSeeded(projectKeys) {
  const jql = `project in (${projectKeys.map((k) => `"${k}"`).join(', ')}) AND labels = "${SEED_LABEL}"`
  const found = new Map()
  for (const issue of await searchAll(jql, ['labels'])) {
    const src = (issue.fields.labels ?? []).find((l) => l.startsWith(SRC_PREFIX))
    if (src) found.set(src.slice(SRC_PREFIX.length), issue.key)
  }
  return found
}

/**
 * Creates the issue, burning issue numbers first (if allowed) so it lands on the
 * fixture number. Returns the real key.
 */
async function createAt(projectKey, target, fields, placeholderTypeId) {
  let created = await post('/rest/api/3/issue', { fields })
  const n = numberOf(created.key)
  if (!opts.pad || n >= target) return created.key

  // Jira's counter is behind the fixture number: delete this attempt, burn the gap
  // with placeholders (bulk-created, then deleted), and create it again.
  await del(`/rest/api/3/issue/${created.key}`)
  let gap = target - n - 1
  while (gap > 0) {
    const batch = Math.min(gap, 50)
    const placeholder = {
      fields: {
        project: { key: projectKey },
        issuetype: { id: placeholderTypeId },
        summary: 'ImpactMesh seed placeholder — safe to delete',
        labels: [PLACEHOLDER_LABEL],
      },
    }
    const res = await post('/rest/api/3/issue/bulk', { issueUpdates: Array.from({ length: batch }, () => placeholder) })
    const made = res?.issues ?? []
    if (!made.length) throw new Error(`Couldn't create placeholder issues in ${projectKey}: ${describe(res)}`)
    await inBatches(made, 10, (i) => del(`/rest/api/3/issue/${i.key}`))
    gap -= made.length
  }
  created = await post('/rest/api/3/issue', { fields })
  return created.key
}

async function moveToCategory(key, category) {
  const issue = await get(`/rest/api/3/issue/${key}?fields=status`)
  if (issue.fields.status?.statusCategory?.key === category) return
  const { transitions = [] } = await get(`/rest/api/3/issue/${key}/transitions`)
  const prefer = category === 'done' ? /^(done|closed|resolved)$/i : /^in progress$/i
  const candidates = transitions.filter((t) => t.to?.statusCategory?.key === category)
  const t = candidates.find((c) => prefer.test(c.to.name)) ?? candidates[0]
  if (!t) {
    warn(`${key}: no transition to a "${category}" status from "${issue.fields.status?.name}"; left as is.`)
    return
  }
  await post(`/rest/api/3/issue/${key}/transitions`, { transition: { id: t.id } })
}

/** Optional custom field writes; a field missing from the screens is reported once and skipped. */
const optionalFieldBroken = new Set()
async function setOptional(key, fieldId, value, label) {
  if (!fieldId || optionalFieldBroken.has(fieldId)) return
  try {
    await put(`/rest/api/3/issue/${key}`, { fields: { [fieldId]: value } })
  } catch (e) {
    optionalFieldBroken.add(fieldId)
    warn(`Couldn't set ${label} (${fieldId}) — probably not on the project's edit screen. Skipping it. ${e.message}`)
  }
}

// ── Confluence ─────────────────────────────────────────────────────────────

async function ensureSpace(spaceKey) {
  const found = await get(`/wiki/api/v2/spaces?keys=${enc(spaceKey)}&limit=1`)
  if (found?.results?.[0]) {
    console.log(`  space ${spaceKey}: exists (${found.results[0].name})`)
    return found.results[0].id
  }
  if (opts.dryRun) {
    console.log(`  space ${spaceKey}: would create "ImpactMesh decisions"`)
    return null
  }
  const name = 'ImpactMesh decisions'
  const description = 'Decision records and reports seeded by ImpactMesh.'
  let res = await http('POST', '/wiki/api/v2/spaces', { key: spaceKey, name, description: { value: description, representation: 'plain' } }, {
    allow: [400, 404, 405],
  })
  if (res.status !== 200 && res.status !== 201) {
    // Older sites: the v1 endpoint.
    res = { body: await post('/wiki/rest/api/space', { key: spaceKey, name, description: { plain: { value: description, representation: 'plain' } } }) }
  }
  console.log(`  space ${spaceKey}: created "${name}"`)
  return String(res.body.id)
}

async function findPage(spaceId, title) {
  const res = await get(`/wiki/api/v2/pages?space-id=${enc(spaceId)}&title=${enc(title)}&limit=1`)
  return res?.results?.[0] ?? null
}

async function ensurePage(spaceId, title, storage, labels) {
  const existing = await findPage(spaceId, title)
  if (existing) return { id: String(existing.id), created: false }
  const page = await post('/wiki/api/v2/pages', { spaceId, status: 'current', title, body: { representation: 'storage', value: storage } })
  await post(`/wiki/rest/api/content/${page.id}/label`, labels.map((name) => ({ prefix: 'global', name })))
  return { id: String(page.id), created: true }
}

function decisionStorage(d, issueTitles, people) {
  const owner = people[d.owner]
    ? `<ac:link><ri:user ri:account-id="${xml(people[d.owner])}" /></ac:link>`
    : `${xml(PEOPLE[d.owner] ?? d.owner)} (demo persona)`
  const rows = [
    ['Status', 'Approved'],
    ['Owner', owner],
    ['Approved on', xml(shift(d.approvedAt))],
    ['Value basis', xml(d.valueBasis)],
    ['Value per day', `${d.valuePerDay ? `$${d.valuePerDay.toLocaleString('en-US')}` : '—'} <em>(enter this in ImpactMesh; it is never read from the page)</em>`],
  ]
  const work = d.issues.length
    ? `<ul>${d.issues
        .map((k) => `<li><a href="${xml(`${SITE}/browse/${real(k)}`)}">${xml(real(k))}</a> — ${xml(issueTitles.get(k) ?? '')}</li>`)
        .join('')}</ul>`
    : '<p>No Jira work is linked to this decision yet.</p>'
  return [
    '<h2>Decision</h2>',
    `<p>${xml(d.text)}</p>`,
    '<h2>Context</h2>',
    `<table><tbody>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</tbody></table>`,
    '<h2>Linked work</h2>',
    work,
  ].join('\n')
}

// ── Clean ──────────────────────────────────────────────────────────────────

async function clean(projectKeys) {
  if (!opts.yes) fail('--clean deletes every issue and page labelled impactmesh-seed. Re-run with --clean --yes to confirm.')
  step('Deleting seeded Jira issues')
  const projects = []
  for (const k of projectKeys) {
    const { status } = await http('GET', `/rest/api/3/project/${enc(k)}`, undefined, { allow: [404] })
    if (status === 200) projects.push(k)
  }
  if (projects.length) {
    const jql = `project in (${projects.map((k) => `"${k}"`).join(', ')}) AND labels in ("${SEED_LABEL}", "${PLACEHOLDER_LABEL}")`
    const issues = await searchAll(jql, ['issuetype'])
    // Children before epics, so deleting an epic never trips over its children.
    issues.sort((a, b) => (a.fields.issuetype?.name === 'Epic') - (b.fields.issuetype?.name === 'Epic'))
    await inBatches(issues, 10, (i) => del(`/rest/api/3/issue/${i.key}?deleteSubtasks=true`, { allow: [404] }))
    console.log(`  deleted ${issues.length} issue(s) in ${projects.join(', ')}`)
  }

  step(`Deleting seeded Confluence pages in ${opts.space}`)
  const cql = `type = page AND space = "${opts.space}" AND label = "${SEED_LABEL}"`
  const res = await http('GET', `/wiki/rest/api/content/search?cql=${enc(cql)}&limit=100`, undefined, { allow: [400, 404] })
  const pages = res.status === 200 ? (res.body?.results ?? []) : []
  await inBatches(pages, 5, (p) => del(`/wiki/api/v2/pages/${p.id}`, { allow: [404] }))
  console.log(`  moved ${pages.length} page(s) to the trash`)
  console.log('\nDone. The Jira projects and the Confluence space were kept; delete them in the admin UI if you want them gone.')
}

// ── Main ───────────────────────────────────────────────────────────────────

async function main() {
  const people = opts.people ? JSON.parse(readFileSync(opts.people, 'utf8')) : {}
  const unknownPeople = Object.keys(people).filter((p) => !(p in PEOPLE))
  if (unknownPeople.length) fail(`--people has unknown persona(s): ${unknownPeople.join(', ')}. Known: ${Object.keys(PEOPLE).join(', ')}`)

  const me = await get('/rest/api/3/myself')
  console.log(`Site ${SITE} · signed in as ${me.displayName}${opts.dryRun ? ' · DRY RUN' : ''}`)
  const accountFor = (persona) => (persona ? (people[persona] ?? me.accountId) : null)
  const projectKeys = PROJECTS.map((p) => realProject(p.key))

  if (opts.clean) return clean(projectKeys)

  if (SHIFT_DAYS) console.log(`Dates shifted by ${SHIFT_DAYS} day(s) so the demo's ${DEMO_TODAY} becomes today (${todayIso}).`)
  const remapped = Object.keys(opts.projectMap).length > 0
  let mismatched = false

  // 1. Projects
  step('Jira projects')
  const projects = {}
  for (const p of PROJECTS) projects[p.key] = await ensureProject(p, me)

  // 2. Fields and link type
  const fields = await get('/rest/api/3/field')
  const fieldId = (name) => fields.find((f) => f.custom && f.name?.toLowerCase() === name)?.id ?? ''
  const startDateField = fieldId('start date')
  const flaggedField = fieldId('flagged')
  const linkTypes = (await get('/rest/api/3/issueLinkType'))?.issueLinkTypes ?? []
  if (!linkTypes.some((t) => t.name === 'Blocks')) fail('This site has no "Blocks" issue link type, which ImpactMesh reads dependencies from.')

  // 3. Plan
  const existing = (await Promise.all(PROJECTS.map((p) => (projects[p.key].created && opts.dryRun ? new Map() : existingSeeded([projects[p.key].key])))))
    .flatMap((m) => [...m])
  for (const [fixture, key] of existing) keyMap.set(fixture, key)
  const items = [
    ...EPICS.map((e) => ({ ...e, type: 'Epic', status: 'in_progress', assignee: e.owner, epic: null })),
    ...ISSUES,
  ]
  const toCreate = items.filter((i) => !keyMap.has(i.key))
  const links = ISSUES.flatMap((i) => (i.blocks ?? []).map((b) => [i.key, b]))

  step('Plan')
  console.log(`  issues: ${items.length} in the seed, ${items.length - toCreate.length} already on the site, ${toCreate.length} to create`)
  console.log(`  links:  ${links.length} "Blocks" links`)
  console.log(`  pages:  ${DECISIONS.length} decision records + 1 reports page in space ${opts.space}`)
  console.log(`  fields: Start date ${startDateField || '(not on this site)'} · Flagged ${flaggedField || '(not on this site)'}`)
  if (opts.dryRun) {
    await ensureSpace(opts.space)
    console.log('\nDry run: nothing was changed.')
    return
  }

  // 4. Issues, in key order per project so epics exist before their children
  //    and padding only ever moves forward.
  step('Creating Jira issues')
  for (const p of PROJECTS) {
    const projectKey = projects[p.key].key
    const mine = toCreate.filter((i) => projectOf(i.key) === p.key).sort((a, b) => numberOf(a.key) - numberOf(b.key))
    if (!mine.length) continue
    const types = await issueTypesFor(projectKey)
    if (mine.some((i) => i.type === 'Spike') && !types.has('spike')) warn(`${projectKey} has no Spike issue type; spikes are created as Tasks.`)
    for (const item of mine) {
      const description = [
        item.description ? resolveRefs(item.description) : null,
        `Seeded by ImpactMesh from the demo workspace (${item.key}).`,
      ].filter(Boolean).join('\n\n')
      const initialAssignee = item.unassignedFrom ? accountFor(item.unassignedFrom) : accountFor(item.assignee)
      const f = {
        project: { key: projectKey },
        issuetype: { id: types.pick(item.type) },
        summary: item.title,
        description: adf(description),
        labels: [SEED_LABEL, `${SRC_PREFIX}${item.key}`],
        duedate: shift(item.dueChange?.from ?? item.due),
        ...(initialAssignee ? { assignee: { accountId: initialAssignee } } : {}),
        ...(item.epic ? { parent: { key: real(item.epic) } } : {}),
      }
      const key = await createAt(projectKey, numberOf(item.key), f, types.pick('Task'))
      keyMap.set(item.key, key)
      if (numberOf(key) !== numberOf(item.key)) {
        mismatched = true
        warn(`${item.key} was created as ${key}${opts.pad ? " (the project's issue counter was already past it)" : ''}.`)
      }
      console.log(`  ${key.padEnd(9)} ${item.type.padEnd(5)} ${item.title}`)

      // Replay the history the demo tells: a slipped due date, an owner who walked away.
      if (item.dueChange) await put(`/rest/api/3/issue/${key}`, { fields: { duedate: shift(item.due) } })
      if (item.unassignedFrom) await put(`/rest/api/3/issue/${key}/assignee`, { accountId: null })
      await setOptional(key, startDateField, shift(item.start), 'Start date')
    }
  }

  // 5. Links. Jira's POST /issueLink reads "inwardIssue blocks outwardIssue"; the
  //    first link is checked against how ImpactMesh reads it, and flipped if not.
  step('Linking dependencies ("Blocks")')
  const blocksLinks = async (key) =>
    ((await get(`/rest/api/3/issue/${real(key)}?fields=issuelinks`)).fields.issuelinks ?? []).filter((l) => l.type?.name === 'Blocks')
  // How mapIssue reads it: on the blocker, a Blocks link whose outwardIssue is the blocked issue.
  const hasLink = async (blocker, blocked) => (await blocksLinks(blocker)).some((l) => l.outwardIssue?.key === real(blocked))
  const send = (a, b) => post('/rest/api/3/issueLink', { type: { name: 'Blocks' }, inwardIssue: { key: real(a) }, outwardIssue: { key: real(b) } })
  let flip = false
  let verified = false
  for (const [blocker, blocked] of links) {
    if (await hasLink(blocker, blocked)) {
      console.log(`  ${real(blocker)} blocks ${real(blocked)} (exists)`)
      continue
    }
    if (flip) await send(blocked, blocker)
    else await send(blocker, blocked)
    if (!verified) {
      verified = true
      if (!(await hasLink(blocker, blocked))) {
        flip = true
        const wrong = (await blocksLinks(blocker)).find((l) => l.inwardIssue?.key === real(blocked))
        if (wrong) await del(`/rest/api/3/issueLink/${wrong.id}`)
        await send(blocked, blocker)
      }
    }
    console.log(`  ${real(blocker)} blocks ${real(blocked)}`)
  }

  // 6. Statuses and flags (idempotent, so a re-run repairs a half-finished seed).
  step('Setting statuses')
  for (const item of items) {
    const key = real(item.key)
    if (item.status === 'in_progress' || item.status === 'blocked') await moveToCategory(key, 'indeterminate')
    if (item.status === 'done') {
      await moveToCategory(key, 'indeterminate')
      await moveToCategory(key, 'done')
    }
    if (item.status === 'blocked') await setOptional(key, flaggedField, [{ value: 'Impediment' }], 'Flagged')
  }
  console.log(`  ${items.length} issues checked`)

  // 7. Confluence
  step('Confluence')
  const spaceId = await ensureSpace(opts.space)
  const issueTitles = new Map(ISSUES.map((i) => [i.key, i.title]))
  for (const d of DECISIONS) {
    const title = `${d.key} — ${d.title}`
    const page = await ensurePage(spaceId, title, decisionStorage(d, issueTitles, people), [DECISION_LABEL, SEED_LABEL])
    console.log(`  ${page.created ? 'created' : 'exists '} ${title}`)
  }
  const reports = await ensurePage(
    spaceId,
    'ImpactMesh reports',
    '<p>Reports published from ImpactMesh appear under this page.</p>',
    [SEED_LABEL],
  )
  console.log(`  ${reports.created ? 'created' : 'exists '} ImpactMesh reports (page id ${reports.id})`)

  // 8. What to put in Admin → Connections
  const team = Object.fromEntries(PROJECTS.map((p) => [projects[p.key].key, p.team]))
  console.log(`
✔ Seeded. In ImpactMesh, open Admin → Connections and set:

  Mode                 Live
  Clock                ${SHIFT_DAYS ? 'Live (dates were shifted to today)' : 'Frozen (fixture dates kept)'}
  Jira projects        ${projectKeys.join(', ')}
  Project teams        ${Object.entries(team).map(([k, v]) => `${k}=${v}`).join(', ')}
  Default project      ${projectKeys[0]}
  Start date field     ${startDateField && !optionalFieldBroken.has(startDateField) ? startDateField : '(leave empty)'}
  Flagged field        ${flaggedField && !optionalFieldBroken.has(flaggedField) ? flaggedField : '(leave empty)'}
  Decision spaces      ${opts.space}
  Decision labels      ${DECISION_LABEL}
  Report space         ${opts.space}
  Report parent page   ${reports.id}

Saving those settings reloads the live data.`)
  if (remapped || mismatched) {
    console.log(
      '\nNote: some epic keys differ from the demo (SALE-1, SALE-2, SALE-3), so those epics show up as new\n' +
        "epics in ImpactMesh rather than the demo's, and the demo's curated relationships won't attach to them.",
    )
  }
  if (warnings.length) console.log(`\n${warnings.length} warning(s) above.`)
}

main().catch((e) => fail(e?.stack ?? String(e)))
