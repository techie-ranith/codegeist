/** Deterministic graph layouts (no randomness). */

export type Point = { x: number; y: number }
export type Lane = { group: string; x: number; y: number; width: number; height: number }
export type Direction = 'LR' | 'TB'

type Edge = { from: string; to: string }

/** Longest-path layering, left → right. Cycles are broken by ignoring back-edges. */
function ranks(ids: string[], edges: Edge[]): Map<string, number> {
  const set = new Set(ids)
  const out = new Map<string, string[]>()
  for (const e of edges) {
    if (!set.has(e.from) || !set.has(e.to) || e.from === e.to) continue
    out.set(e.from, [...(out.get(e.from) ?? []), e.to])
  }
  // Order by DFS finish time to get a topological order that tolerates cycles.
  const state = new Map<string, 0 | 1 | 2>()
  const order: string[] = []
  const back = new Set<string>()
  const visit = (id: string) => {
    state.set(id, 1)
    for (const n of out.get(id) ?? []) {
      const s = state.get(n) ?? 0
      if (s === 1) back.add(`${id}>${n}`)
      else if (s === 0) visit(n)
    }
    state.set(id, 2)
    order.push(id)
  }
  for (const id of ids) if (!state.get(id)) visit(id)
  order.reverse()
  const rank = new Map<string, number>(ids.map((id) => [id, 0]))
  for (const id of order) {
    for (const n of out.get(id) ?? []) {
      if (back.has(`${id}>${n}`)) continue
      rank.set(n, Math.max(rank.get(n)!, rank.get(id)! + 1))
    }
  }
  return rank
}

export function layeredLayout(
  ids: string[],
  edges: Edge[],
  opts: {
    colGap?: number
    rowGap?: number
    groupOf?: (id: string) => string
    fixedRank?: (id: string) => number | undefined
    /** LR: ranks are columns. TB: ranks are rows. */
    direction?: Direction
  } = {},
): { positions: Record<string, Point>; lanes: Lane[] } {
  const colGap = opts.colGap ?? 250
  const rowGap = opts.rowGap ?? 175
  const tb = opts.direction === 'TB'
  const r = ranks(ids, edges)
  if (opts.fixedRank) for (const id of ids) {
    const f = opts.fixedRank(id)
    if (f !== undefined) r.set(id, f)
  }
  const preds = new Map<string, string[]>()
  for (const e of edges) preds.set(e.to, [...(preds.get(e.to) ?? []), e.from])

  const byRank = new Map<number, string[]>()
  for (const id of ids) byRank.set(r.get(id)!, [...(byRank.get(r.get(id)!) ?? []), id])
  const maxRank = Math.max(0, ...byRank.keys())

  // Barycentre ordering sweep for fewer crossings.
  const orderIdx = new Map<string, number>()
  for (let k = 0; k <= maxRank; k++) {
    const list = byRank.get(k) ?? []
    const bary = (id: string) => {
      const ps = (preds.get(id) ?? []).filter((p) => orderIdx.has(p))
      return ps.length ? ps.reduce((s, p) => s + orderIdx.get(p)!, 0) / ps.length : Number.MAX_SAFE_INTEGER / 2
    }
    list.sort((a, b) => {
      const ga = opts.groupOf?.(a) ?? ''
      const gb = opts.groupOf?.(b) ?? ''
      return ga.localeCompare(gb) || bary(a) - bary(b) || a.localeCompare(b)
    })
    list.forEach((id, i) => orderIdx.set(id, i))
    byRank.set(k, list)
  }

  const positions: Record<string, Point> = {}
  const lanes: Lane[] = []
  if (!opts.groupOf) {
    for (const [k, list] of byRank) {
      list.forEach((id, i) => {
        const along = (i - (list.length - 1) / 2) * (tb ? colGap : rowGap)
        positions[id] = tb ? { x: along, y: k * rowGap } : { x: k * colGap, y: along }
      })
    }
    return { positions, lanes }
  }

  const groups = [...new Set(ids.map((id) => opts.groupOf!(id)))].sort()
  // Lanes are stacked across the flow: rows for LR, columns for TB.
  const crossGap = tb ? colGap : rowGap
  let offset = 0
  for (const g of groups) {
    let slots = 1
    for (const [k, list] of byRank) {
      const inGroup = list.filter((id) => opts.groupOf!(id) === g)
      slots = Math.max(slots, inGroup.length)
      inGroup.forEach((id, i) => {
        positions[id] = tb ? { x: offset + i * colGap, y: k * rowGap } : { x: k * colGap, y: offset + i * rowGap }
      })
    }
    const span = (maxRank + 1) * (tb ? rowGap : colGap)
    lanes.push(
      tb
        ? { group: g, x: offset - colGap * 0.4, y: -rowGap * 0.35, width: slots * colGap, height: span }
        : { group: g, x: -colGap * 0.3, y: offset - rowGap * 0.45, width: span, height: slots * rowGap },
    )
    offset += slots * crossGap + crossGap * 0.3
  }
  return { positions, lanes }
}

/** Fruchterman–Reingold style relaxation from a deterministic start. */
export function forceLayout(ids: string[], edges: Edge[], start: Record<string, Point>, iterations = 260): Record<string, Point> {
  const k = 210
  const pos = new Map(ids.map((id, i) => [id, { ...(start[id] ?? { x: (i % 5) * k, y: Math.floor(i / 5) * k }) }]))
  let temp = 120
  const set = new Set(ids)
  const es = edges.filter((e) => set.has(e.from) && set.has(e.to) && e.from !== e.to)
  for (let it = 0; it < iterations; it++) {
    const disp = new Map(ids.map((id) => [id, { x: 0, y: 0 }]))
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = pos.get(ids[i])!
        const b = pos.get(ids[j])!
        let dx = a.x - b.x
        let dy = a.y - b.y
        let d = Math.hypot(dx, dy)
        if (d < 0.01) {
          dx = (i - j) * 0.1
          dy = 0.1
          d = Math.hypot(dx, dy)
        }
        const f = (k * k) / d
        const da = disp.get(ids[i])!
        const db = disp.get(ids[j])!
        da.x += (dx / d) * f
        da.y += (dy / d) * f
        db.x -= (dx / d) * f
        db.y -= (dy / d) * f
      }
    }
    for (const e of es) {
      const a = pos.get(e.from)!
      const b = pos.get(e.to)!
      const dx = a.x - b.x
      const dy = a.y - b.y
      const d = Math.max(0.01, Math.hypot(dx, dy))
      const f = (d * d) / k
      const da = disp.get(e.from)!
      const db = disp.get(e.to)!
      da.x -= (dx / d) * f
      da.y -= (dy / d) * f
      db.x += (dx / d) * f
      db.y += (dy / d) * f
    }
    for (const id of ids) {
      const d = disp.get(id)!
      const len = Math.max(0.01, Math.hypot(d.x, d.y))
      const p = pos.get(id)!
      p.x += (d.x / len) * Math.min(len, temp)
      p.y += (d.y / len) * Math.min(len, temp)
    }
    temp = Math.max(2, temp * 0.97)
  }
  return Object.fromEntries([...pos.entries()].map(([id, p]) => [id, { x: Math.round(p.x), y: Math.round(p.y) }]))
}
