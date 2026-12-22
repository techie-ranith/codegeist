/**
 * Step 2: performs the demo in headless Chrome, in time with the narration, and
 * captures every painted frame (CDP screencast) at 1920×1080.
 *
 * The app is the web demo build (client/dist), served by `vite preview`. The
 * layout is 1440×810 CSS px at a 4/3 device scale, so the UI reads at the size
 * people use it, rendered sharp at 1080p.
 *
 * Output: frames in $DEMO_WORK (default ~/.cache/impactmesh-demo-video/frames)
 * and out/timeline.json (frame timestamps + when each narration line starts).
 */
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { CHAPTERS, LINES } from './narration.mjs'

const HERE = new URL('./', import.meta.url).pathname
const CLIENT = join(HERE, '../../client')
const OUT = join(HERE, 'out')
const WORK = process.env.DEMO_WORK ?? join(homedir(), '.cache/impactmesh-demo-video')
const FRAMES = join(WORK, 'frames')
const PORT = Number(process.env.DEMO_PORT ?? 4321)
const BASE = `http://localhost:${PORT}`
const CHROME = process.env.CHROME ?? join(homedir(), '.cache/ms-playwright/chromium-1260/chrome-linux64/chrome')

const voice = JSON.parse(readFileSync(join(OUT, 'voice/lines.json'), 'utf8'))
const LINE = Object.fromEntries(LINES.map((l) => [l.id, l]))

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ── serve the web demo ──────────────────────────────────────────────────────
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: CLIENT, stdio: 'ignore', detached: true })
// npx starts vite as a child: stop the whole process group.
const stopServer = () => {
  try {
    process.kill(-server.pid, 'SIGTERM')
  } catch {
    /* already gone */
  }
}
process.on('exit', stopServer)
for (let i = 0; ; i++) {
  try {
    if ((await fetch(BASE)).ok) break
  } catch {
    /* not up yet */
  }
  if (i > 60) throw new Error(`vite preview did not start on ${BASE}. Run \`npm run build\` in client/ first.`)
  await sleep(500)
}

// ── browser ─────────────────────────────────────────────────────────────────
const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--hide-scrollbars', '--force-color-profile=srgb', '--disable-features=Translate', '--mute-audio'],
})
const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 4 / 3, colorScheme: 'light', locale: 'en-US' })
const page = await context.newPage()
await page.goto(`${BASE}/#/home`)
const hero = page.locator('section[aria-label="Value at risk"]')
await hero.waitFor()
await page.evaluate(() => document.fonts.ready)
await page.addScriptTag({ content: readFileSync(join(HERE, 'stage.js'), 'utf8') })
await page.evaluate(() => window.__demo.cardInstant(''))
await sleep(800)

// ── capture ─────────────────────────────────────────────────────────────────
rmSync(FRAMES, { recursive: true, force: true })
mkdirSync(FRAMES, { recursive: true })
mkdirSync(OUT, { recursive: true })
const cdp = await context.newCDPSession(page)
const frames = []
const writes = []
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  const file = join(FRAMES, `${String(frames.length + 1).padStart(6, '0')}.jpg`)
  frames.push({ file, ts: metadata.timestamp })
  writes.push(writeFile(file, Buffer.from(data, 'base64')))
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
})
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 93, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 })
await page.evaluate(() => window.__demo.move(1150, 560, 10))
await sleep(700)

// ── helpers ─────────────────────────────────────────────────────────────────
const marks = []
let chapterShown = null

/** Plays one narration line: captions + chapter chip, runs `actions` alongside the voice, then a short breath. */
async function beat(id, actions = async () => {}, { captions = true, tail = 380 } = {}) {
  const line = LINE[id]
  const seconds = voice[id].seconds
  const chapter = CHAPTERS[line.chapter] || ''
  if (chapter !== chapterShown) {
    await page.evaluate((c) => window.__demo.chapter(c), chapter)
    chapterShown = chapter
  }
  await page.evaluate(([t, s]) => window.__demo.caption(t, s), [captions ? line.text : '', seconds])
  marks.push({ id, t: Date.now() / 1000 })
  const t0 = Date.now()
  await Promise.all([actions(), sleep(seconds * 1000)])
  const over = (Date.now() - t0) / 1000 - seconds
  console.log(`${id.padEnd(8)} ${seconds.toFixed(1)}s${over > 0.4 ? `  (actions ran ${over.toFixed(1)}s past the voice)` : ''}`)
  await sleep(tail)
}

async function box(loc) {
  await loc.waitFor({ state: 'visible', timeout: 15000 })
  return loc.boundingBox()
}
async function point(loc, ax = 0.5, ay = 0.5) {
  const b = await box(loc)
  return { x: b.x + b.width * ax, y: b.y + b.height * ay, b }
}
async function moveTo(loc, { ax, ay, ms } = {}) {
  const p = await point(loc, ax, ay)
  await page.evaluate(([x, y, t]) => window.__demo.move(x, y, t), [p.x, p.y, ms])
  await page.mouse.move(p.x, p.y)
  return p
}
async function click(loc, opts) {
  const p = await moveTo(loc, opts)
  await page.evaluate(() => window.__demo.press())
  await page.mouse.click(p.x, p.y)
  return p
}
const zoom = (scale, x, y, ms) => page.evaluate(([s, x, y, ms]) => window.__demo.zoom(s, x, y, ms), [scale, x, y, ms])
const unzoom = (ms = 900) => zoom(1, undefined, undefined, ms)
async function zoomTo(loc, scale, { ax = 0.5, ay = 0.5, ms } = {}) {
  const b = await box(loc)
  await zoom(scale, b.x + b.width * ax, b.y + b.height * ay, ms)
}
/** Scrolls the page's main column so `loc` sits `offset` px from its top. Call at zoom 1. */
async function scrollTo(loc, offset = 28, ms = 1300) {
  await loc.waitFor({ state: 'attached', timeout: 15000 })
  await loc.evaluate(
    (el, [off, ms]) => {
      const c = el.closest('main') || document.querySelector('main')
      const top = c.scrollTop + el.getBoundingClientRect().top - c.getBoundingClientRect().top - off
      c.id ||= 'main'
      return window.__demo.scroll(`#${c.id}`, top, ms)
    },
    [offset, ms],
  )
}
const scrollTop = (ms = 1000) => page.evaluate((ms) => window.__demo.scroll('#main', 0, ms), ms)
const card = (fn, ...args) => page.evaluate(fn, args)

const sidebar = page.locator('nav[aria-label="Primary"]')
const tabs = page.locator('nav[aria-label="Analysis"]')

// ── the film ────────────────────────────────────────────────────────────────

// Cold open: three title cards.
await beat(
  'intro-1',
  () =>
    card(() =>
      window.__demo.card(`
      <p class="dm-eyebrow rise" style="--d:.1s">Every delivery team knows this moment</p>
      <h1 class="dm-h1 rise" style="--d:.35s">An epic slips two weeks.</h1>
      <div class="dm-qs">
        <span class="dm-q pop" style="--d:1.9s">What breaks?</span>
        <span class="dm-q pop" style="--d:2.7s">Who’s affected?</span>
        <span class="dm-q hot pop" style="--d:3.6s">What does it cost?</span>
      </div>`),
    ),
  { captions: false },
)
await beat(
  'intro-2',
  () =>
    card(() =>
      window.__demo.card(`
      <h2 class="dm-h2 rise" style="--d:.1s">The answer is scattered.</h2>
      <div class="dm-cols">
        <div class="dm-tile pop" style="--d:2.6s"><div class="k">Dependencies</div><div class="v">live in Jira</div></div>
        <div class="dm-tile pop" style="--d:4.1s"><div class="k">Decisions</div><div class="v">live in Confluence</div></div>
        <div class="dm-tile bad pop" style="--d:5.6s"><div class="k">The cost of delay</div><div class="v">lives nowhere</div></div>
      </div>`),
    ),
  { captions: false },
)
await beat(
  'intro-3',
  () =>
    card(() =>
      window.__demo.card(`
      <div class="dm-brand pop" style="--d:.1s">${window.__demo.LOGO}<div class="dm-word">Impact<b>Mesh</b></div></div>
      <p class="dm-sub rise" style="--d:.9s">Puts a number on delay — across Jira and Confluence.</p>
      <div class="dm-pills">
        <span class="dm-pill rise" style="--d:2.6s">Atlassian Forge</span>
        <span class="dm-pill rise" style="--d:3.0s">Jira</span>
        <span class="dm-pill rise" style="--d:3.4s">Confluence</span>
        <span class="dm-pill rise" style="--d:3.8s">Rovo</span>
      </div>`),
    ),
  { captions: false, tail: 700 },
)
await page.evaluate(() => window.__demo.hideCard())

// 01 Overview
const figure = hero.locator('button[aria-label="How is this calculated?"]').first()
await beat('ov-1', async () => {
  await sleep(500)
  await moveTo(figure)
  await zoomTo(hero, 1.32, { ax: 0.3, ay: 0.3, ms: 1400 })
})
await beat('ov-2', async () => {
  await unzoom(700)
  await click(figure)
  await sleep(500)
  const pop = page.locator('[role="dialog"]').last()
  const b = await box(pop)
  const h = await box(hero)
  await zoom(1.3, (b.x + h.x) / 2 + 120, b.y + 60, 1200)
})
await beat('ov-3', async () => {
  await page.keyboard.press('Escape')
  await sleep(300)
  await moveTo(hero.locator('a').first(), { ax: 0.3 })
  await sleep(1500)
  await moveTo(hero.getByText('Show me why'))
})
await beat('ov-4', async () => {
  await unzoom(1000)
  for (const label of ['Decisions stalled', 'Critical-path items blocked', 'Teams over capacity']) {
    await moveTo(page.getByText(label, { exact: false }).first(), { ax: 0.4 })
    await sleep(700)
  }
})

// 02 Recommendation
const rec = page.getByText('What we recommend').locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
await beat('rec-1', async () => {
  await scrollTo(page.getByText('What we recommend'), 90)
  await moveTo(rec.getByText('Days won back'))
  await zoomTo(rec, 1.22, { ax: 0.4, ay: 0.55, ms: 1300 })
  await sleep(700)
  await moveTo(rec.getByText('Saves'))
  await sleep(1300)
  await moveTo(rec.getByText('Cost', { exact: true }))
})
await beat('rec-2', async () => {
  await unzoom(800)
  await click(rec.getByRole('button', { name: 'Approve', exact: true }))
  await sleep(4200)
  await page.keyboard.press('Escape')
})

// 03 Analysis
await beat('an-1', async () => {
  await scrollTop(700)
  await click(sidebar.getByRole('link', { name: 'Analysis' }))
  await sleep(600)
  for (const t of ['Dependencies', 'What-if', 'Value chain']) {
    await moveTo(tabs.getByRole('link', { name: t }), { ms: 450 })
    await sleep(350)
  }
})
await beat('an-2', async () => {
  await click(tabs.getByRole('link', { name: 'What-if' }))
  await sleep(700)
  await click(page.getByRole('button', { name: 'Sale prices late · 30 days', exact: true }))
  await sleep(1500)
  await scrollTo(page.getByText('What it costs', { exact: true }).first(), 24, 1500)
})
await beat('an-3', async () => {
  const cost = page.getByText('What it costs', { exact: true }).first().locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
  await moveTo(cost, { ax: 0.3, ay: 0.45 })
  await zoomTo(cost, 1.25, { ax: 0.4, ay: 0.4, ms: 1300 })
})
await beat('an-4', async () => {
  await unzoom(800)
  await scrollTo(page.getByRole('heading', { name: 'Ways to fix it' }), 24, 1500)
  const cards = page.getByRole('heading', { name: 'Ways to fix it' }).locator('xpath=following-sibling::*[1]')
  await moveTo(cards, { ax: 0.18, ay: 0.4 })
  await sleep(900)
  await moveTo(cards, { ax: 0.5, ay: 0.4 })
  await sleep(900)
  await moveTo(cards, { ax: 0.82, ay: 0.4 })
})
await beat('an-5', async () => {
  await click(tabs.getByRole('link', { name: 'Dependencies' }))
  await sleep(1400)
  await moveTo(page.locator('main').first(), { ax: 0.45, ay: 0.55 })
})

// 04 Decisions and value chain
await beat('dec-1', async () => {
  await click(tabs.getByRole('link', { name: 'Decisions' }))
  await sleep(900)
  const row = page.getByRole('link', { name: /Give 20% off in the New Year Sale/ })
  await moveTo(row, { ax: 0.4 })
  await zoomTo(page.locator('table').first(), 1.2, { ax: 0.5, ay: 0.3, ms: 1300 })
  await sleep(600)
  await moveTo(page.locator('tbody tr').first().locator('td').last(), { ax: 0.7 })
})
await beat('dec-2', async () => {
  await unzoom(700)
  await click(page.getByRole('link', { name: /Give 20% off in the New Year Sale/ }), { ax: 0.3 })
  await sleep(900)
  const worth = page.getByRole('heading', { name: 'What a day of delay is worth' })
  await scrollTo(worth, 60, 1400)
  const value = worth.locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
  await moveTo(value, { ax: 0.3, ay: 0.55 })
  await zoomTo(value, 1.25, { ax: 0.35, ay: 0.5, ms: 1200 })
})
await beat('dec-3', async () => {
  await unzoom(700)
  await click(tabs.getByRole('link', { name: 'Value chain' }))
  await sleep(1300)
  await page.evaluate(() => window.__demo.scroll('#main', 380, 2200))
})

// 05 Map and search
await beat('map-1', async () => {
  await click(sidebar.getByRole('link', { name: 'Overview' }))
  await hero.waitFor()
  await sleep(500)
  await scrollTo(page.locator('#map'), 16, 1800)
  const map = page.locator('#map')
  await click(map.getByRole('button', { name: /Decisions/ }).first())
  await sleep(1500)
  await click(map.getByRole('button', { name: /Projects/ }).first())
})
await beat('map-2', async () => {
  await scrollTop(1100)
  const search = page.getByRole('combobox')
  await click(search, { ax: 0.3 })
  await search.pressSequentially('SALE-5', { delay: 140 })
  await sleep(800)
  await moveTo(page.locator('#header-search-list button').first(), { ax: 0.35 })
  await sleep(1400)
  await page.keyboard.press('Escape')
})

// 06 Impact Analyst
await beat('ag-1', async () => {
  await click(page.getByRole('button', { name: 'Ask the Impact Analyst' }))
  await sleep(700)
  await click(page.getByRole('button', { name: 'Make the chat larger' }))
})
await beat('ag-2', async () => {
  const input = page.locator('#agent-bubble-input')
  await click(input, { ax: 0.3 })
  await input.pressSequentially('Why might the sale start late?', { delay: 45 })
  await sleep(250)
  await page.keyboard.press('Enter')
  await sleep(1200)
  await moveTo(page.locator('section[aria-label="Impact Analyst chat"]'), { ax: 0.45, ay: 0.55 })
})

// 07 Built on Forge
const FEATS = [
  ['◎', 'Runs on Atlassian', 'Eligible for Runs on Atlassian. No data leaves the platform.'],
  ['≡', 'One engine, everywhere', 'The app, the Rovo agent and Confluence reports compute the same figures.'],
  ['◉', 'Reads as you', 'Jira and Confluence permissions always apply. No one sees more than they can.'],
  ['✓', 'Human in the loop', 'Nothing is written to Jira or Confluence without an approval.'],
  ['◆', 'Sample workspace included', 'Explore every feature on day one, before connecting anything.'],
  ['↗', 'Live in one step', 'Choose projects, test the connection, switch to your own data.'],
]
await page.evaluate(() => window.__demo.cursorVisible(false))
await beat(
  'tr-1',
  async () => {
    await card(
      ([feats]) =>
        window.__demo.card(`
        <p class="dm-eyebrow rise" style="--d:.1s">Built on Atlassian Forge</p>
        <h2 class="dm-h2 rise" style="--d:.3s">Trustworthy by design</h2>
        <div class="dm-grid">${feats
          .map(([ic, t, d], i) => `<div class="dm-feat f${Math.floor(i / 2)}"><div class="ic">${ic}</div><div class="t">${t}</div><div class="d">${d}</div></div>`)
          .join('')}</div>`),
      FEATS,
    )
    await sleep(900)
    await page.evaluate(() => window.__demo.reveal('.f0'))
  },
  { captions: false },
)
await beat('tr-2', () => page.evaluate(() => window.__demo.reveal('.f1')), { captions: false })
await beat('tr-3', () => page.evaluate(() => window.__demo.reveal('.f2')), { captions: false, tail: 900 })

// Outro
await beat(
  'outro-1',
  () =>
    card(() =>
      window.__demo.card(`
      <div class="dm-brand pop" style="--d:.1s">${window.__demo.LOGO}<div class="dm-word">Impact<b>Mesh</b></div></div>
      <p class="dm-sub rise" style="--d:.8s">Know what a slip costs — before you approve it.</p>
      <div class="dm-pills">
        <span class="dm-pill rise" style="--d:1.4s">Jira</span>
        <span class="dm-pill rise" style="--d:1.6s">Confluence</span>
        <span class="dm-pill rise" style="--d:1.8s">Rovo</span>
        <span class="dm-pill rise" style="--d:2.0s">Built on Atlassian Forge</span>
      </div>
      <div class="dm-foot rise" style="--d:2.4s">Codegeist 2026</div>`),
    ),
  { captions: false, tail: 2600 },
)

// ── finish ──────────────────────────────────────────────────────────────────
const end = Date.now() / 1000
await cdp.send('Page.stopScreencast')
await Promise.all(writes)
await browser.close()
stopServer()

if (!frames.length) throw new Error('No frames were captured.')
writeFileSync(join(OUT, 'timeline.json'), JSON.stringify({ frames, marks, end }, null, 0))
console.log(`captured ${frames.length} frames over ${(end - frames[0].ts).toFixed(1)}s → ${FRAMES}`)
