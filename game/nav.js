/**
 * Puppy Workbench — where a dog can walk, and the way it takes (user 2026-12-01:
 * "狗会穿过房子，应该绕过去").
 *
 * The island is a grid of 0.4 m cells. Buildings, the crate, tree trunks, rocks,
 * beds and pots block their cells, grown by half a dog so a body does not clip
 * them. A* finds the cheapest way; sandy paths cost less than grass, so dogs keep
 * to the paths when that is not a long way round. The cell route is then pulled
 * straight where nothing is in the way and its corners rounded. Pure data: no
 * three.js here, so routes can be checked in Node.
 */
import {
  ISLAND, SIZES, ZONES, TREES, ROCKS, BED_COUNT, MAX_SHEDS,
  bedDistance, pathDistance, potSlot, shedSlot,
} from './layout.js'

const CELL = 0.4
const MIN_X = -22, MAX_X = 22, MIN_Z = -22, MAX_Z = 30
const COLS = Math.round((MAX_X - MIN_X) / CELL), ROWS = Math.round((MAX_Z - MIN_Z) / CELL)
const BODY = 0.45 // half a dog's width, plus a little air
const ON_PATH = 1, ON_GRASS = 1.7

/** Rectangles [cx, cz, half width, half depth] and circles [cx, cz, r] that block. */
function obstacles() {
  const H = SIZES.house
  const rects = [
    [ZONES.house.x, ZONES.house.z, H.width / 2 + 0.25, H.depth / 2 + 0.25],
    [ZONES.house.x - 1.47, ZONES.house.z + H.depth / 2 + 0.24, 0.8, 0.25], // bench by the door
    [ZONES.crate.x, ZONES.crate.z, 0.45, 0.36],
    [ZONES.kennel.x, ZONES.kennel.z, SIZES.kennel.width / 2 + 0.1, SIZES.kennel.depth / 2 + 0.1],
  ]
  for (let i = 0; i < MAX_SHEDS; i++) {
    const s = shedSlot(i)
    rects.push([s.x, s.z, SIZES.shed.width / 2 + 0.2, SIZES.shed.depth / 2 + 0.1])
  }
  const circles = [
    [ZONES.mill.x, ZONES.mill.z, SIZES.mill.baseRadius + 0.3],
    ...TREES.map(([x, z]) => [x, z, 0.75]),
    ...ROCKS.map(([x, z, size]) => [x, z, size * 0.5]),
    ...Array.from({ length: 40 }, (_, i) => potSlot(i)).map((p) => [p.x, p.z, 0.32 * p.size]),
  ]
  return { rects, circles }
}

/** True where a dog may stand: on the island (or the pier), clear of everything. */
function walkable(x, z, { rects, circles }) {
  const onPier = Math.abs(x - ZONES.pier.x) < SIZES.pier.width / 2 - 0.2 &&
    z > ZONES.pier.z - 1 && z < ZONES.pier.z + SIZES.pier.length - 0.8
  if (!onPier && Math.hypot(x, z) > ISLAND.sand - 0.6) return false
  if (rects.some(([cx, cz, w, d]) => Math.abs(x - cx) < w + BODY && Math.abs(z - cz) < d + BODY)) return false
  if (circles.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r + BODY)) return false
  for (let i = 0; i < BED_COUNT; i++) if (bedDistance(i, x, z) < BODY - 0.15) return false
  return true
}

let grid = null
/** Per cell: 0 = blocked, otherwise the cost of stepping onto it. Built once. */
function costs() {
  if (grid) return grid
  const shapes = obstacles()
  grid = new Float32Array(COLS * ROWS)
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = MIN_X + (c + 0.5) * CELL, z = MIN_Z + (r + 0.5) * CELL
      grid[r * COLS + c] = walkable(x, z, shapes) ? (pathDistance(x, z) < 0 ? ON_PATH : ON_GRASS) : 0
    }
  }
  return grid
}

const cellOf = (p) => [Math.floor((p.x - MIN_X) / CELL), Math.floor((p.z - MIN_Z) / CELL)]
const centre = (c, r) => ({ x: MIN_X + (c + 0.5) * CELL, z: MIN_Z + (r + 0.5) * CELL })
const inside = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS

/** Is the point on a walkable cell? */
export function canStand(p) {
  const [c, r] = cellOf(p)
  return inside(c, r) && costs()[r * COLS + c] > 0
}

/** The nearest walkable cell to p (a goal may sit on a blocked edge, e.g. by a door). */
function nearestOpen(p) {
  const g = costs()
  const [c0, r0] = cellOf(p)
  for (let ring = 0; ring < 12; ring++) {
    let best = null, bestD = Infinity
    for (let dr = -ring; dr <= ring; dr++) {
      for (let dc = -ring; dc <= ring; dc++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== ring) continue
        const c = c0 + dc, r = r0 + dr
        if (!inside(c, r) || !g[r * COLS + c]) continue
        const q = centre(c, r), d = Math.hypot(q.x - p.x, q.z - p.z)
        if (d < bestD) { bestD = d; best = [c, r] }
      }
    }
    if (best) return best
  }
  return null
}

/**
 * Cost of walking the straight line a -> b, or Infinity if it touches a blocked
 * cell. Visits every cell the line passes through (grid traversal, exact), each
 * charged for the length of line inside it.
 */
function line(a, b) {
  const g = costs()
  const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz)
  let [c, r] = cellOf(a)
  const [ce, re] = cellOf(b)
  const sc = Math.sign(dx), sr = Math.sign(dz)
  const fx = (a.x - MIN_X) / CELL, fz = (a.z - MIN_Z) / CELL
  const ux = dx / CELL, uz = dz / CELL // cells per unit t
  let tx = sc > 0 ? (c + 1 - fx) / ux : sc < 0 ? (c - fx) / ux : Infinity
  let tz = sr > 0 ? (r + 1 - fz) / uz : sr < 0 ? (r - fz) / uz : Infinity
  const stepX = sc ? Math.abs(1 / ux) : Infinity, stepZ = sr ? Math.abs(1 / uz) : Infinity
  const at = (cc, rr) => (inside(cc, rr) ? g[rr * COLS + cc] : 0)
  let t = 0, cost = 0
  for (let guard = 0; guard < 4 * (COLS + ROWS); guard++) {
    const v = at(c, r)
    if (!v) return Infinity
    if (c === ce && r === re) return cost + v * len * (1 - t)
    const next = Math.min(tx, tz, 1)
    cost += v * len * (next - t)
    t = next
    if (Math.abs(tx - tz) < 1e-9) { // through a corner: both side cells must be open
      if (!at(c + sc, r) || !at(c, r + sr)) return Infinity
      c += sc; r += sr; tx += stepX; tz += stepZ
    } else if (tx < tz) { c += sc; tx += stepX } else { r += sr; tz += stepZ }
  }
  return cost
}

/** A* over the grid (8 neighbours, no corner cutting). Returns cell centres or null. */
function search(start, goal) {
  const g = costs()
  const startI = start[1] * COLS + start[0], goalI = goal[1] * COLS + goal[0]
  const best = new Float32Array(COLS * ROWS).fill(Infinity)
  const from = new Int32Array(COLS * ROWS).fill(-1)
  const closed = new Uint8Array(COLS * ROWS)
  const [gc, gr] = goal
  const h = (c, r) => Math.hypot(c - gc, r - gr) * CELL * ON_PATH
  const heap = [] // [f, index]
  const push = (f, i) => {
    heap.push([f, i])
    let k = heap.length - 1
    while (k > 0) {
      const p = (k - 1) >> 1
      if (heap[p][0] <= heap[k][0]) break
      ;[heap[p], heap[k]] = [heap[k], heap[p]]
      k = p
    }
  }
  const pop = () => {
    const top = heap[0], last = heap.pop()
    if (heap.length) {
      heap[0] = last
      let k = 0
      for (;;) {
        const l = 2 * k + 1, r = l + 1
        let m = k
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r
        if (m === k) break
        ;[heap[m], heap[k]] = [heap[k], heap[m]]
        k = m
      }
    }
    return top
  }
  best[startI] = 0
  push(h(start[0], start[1]), startI)
  while (heap.length) {
    const [, i] = pop()
    if (closed[i]) continue
    closed[i] = 1
    if (i === goalI) break
    const c = i % COLS, r = (i - c) / COLS
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue
        const nc = c + dc, nr = r + dr
        if (!inside(nc, nr)) continue
        const j = nr * COLS + nc
        if (!g[j] || closed[j]) continue
        if (dc && dr && (!g[r * COLS + nc] || !g[nr * COLS + c])) continue // no squeezing past a corner
        const step = best[i] + g[j] * CELL * (dc && dr ? Math.SQRT2 : 1)
        if (step < best[j]) {
          best[j] = step
          from[j] = i
          push(step + h(nc, nr), j)
        }
      }
    }
  }
  if (!closed[goalI]) return null
  const cells = []
  for (let i = goalI; i !== -1; i = from[i]) cells.push(centre(i % COLS, (i - (i % COLS)) / COLS))
  return cells.reverse()
}

/** Pull a cell route straight wherever a straight line is clear and not dearer. */
function straighten(points) {
  const out = [points[0]]
  const sum = [0] // cost along the route up to each point
  for (let k = 1; k < points.length; k++) sum.push(sum[k - 1] + line(points[k - 1], points[k]))
  let i = 0
  while (i < points.length - 1) {
    let j = points.length - 1
    for (; j > i + 1; j--) {
      if (line(points[i], points[j]) <= sum[j] - sum[i] + 0.2) break
    }
    out.push(points[j])
    i = j
  }
  return out
}

/** Round the corners (one Chaikin pass), keeping any cut that stays clear. */
function round(points) {
  if (points.length < 3) return points
  const out = [points[0]]
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1], b = points[i], c = points[i + 1]
    const p = { x: b.x + (a.x - b.x) * 0.25, z: b.z + (a.z - b.z) * 0.25 }
    const q = { x: b.x + (c.x - b.x) * 0.25, z: b.z + (c.z - b.z) * 0.25 }
    if (line(out[out.length - 1], p) < Infinity && line(p, q) < Infinity) out.push(p, q)
    else out.push(b)
  }
  out.push(points[points.length - 1])
  return out
}

/**
 * The way a dog walks from `from` to `to`: a list of points starting at `from`
 * and ending exactly at `to`. Falls back to the straight line when either end is
 * off the map or no way exists.
 */
export function route(from, to) {
  const a = { x: from.x, z: from.z }, b = { x: to.x, z: to.z }
  if (line(a, b) < Infinity && Math.hypot(b.x - a.x, b.z - a.z) < 1.5) return [a, b]
  const start = nearestOpen(a), goal = nearestOpen(b)
  if (!start || !goal) return [a, b]
  const cells = search(start, goal)
  if (!cells) return [a, b]
  // the real ends: step from `from` onto the grid route and off it onto `to`
  const near = (p, q) => Math.hypot(p.x - q.x, p.z - q.z) < 0.05
  const full = [a, ...cells.filter((p) => !near(p, a) && !near(p, b)), b]
  return round(straighten(full))
}

/** Length of a route in metres. */
export function routeLength(points) {
  let len = 0
  for (let i = 1; i < points.length; i++) len += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z)
  return len
}
