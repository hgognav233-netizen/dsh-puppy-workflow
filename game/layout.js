/**
 * Puppy Workbench — island layout in metres (spec: docs/设计/设计-2026-11-29-游戏化小岛.md §7,
 * plan drawing: docs/设计/概念图-2026-11-29/比例表与小岛平面.html).
 *
 * World axes: x to the right, z towards the camera (the plan's "south"), y up.
 * A plan point (x, y) is the world point (x, z = y). Pure data: no three.js here,
 * so the numbers can be checked in Node.
 */

export const ISLAND = { grass: 18, sand: 21, foam: 23.5 }
export const SEA_Y = -0.6
// [frequency, phase, amplitude in metres], shared by the beach mesh and water shader.
export const SHORE_HARMONICS = [[3, 0.5, 0.46], [5, -0.9, 0.25], [8, 0.4, 0.13], [13, -0.6, 0.09]]
export const SHORE_SLOPE = 0.58 // vertical drop per metre across the waterline

/** Display sizes (metres) after the agreed exaggeration. */
export const SIZES = {
  dog: { shoulder: 0.8, length: 1.3 },
  helper: { shoulder: 0.7, length: 1.1 },
  drop: 0.55,
  house: { width: 6, depth: 5, eave: 3.2, ridge: 5, door: { width: 1.0, height: 2.1 } },
  plaza: { width: 5, depth: 4 },
  bed: { height: 0.14 }, // a low mound of dug soil, no edging; outline, size and angle per bed: see BEDS
  pot: { radius: 0.3, height: 0.5 },
  mill: { tower: 9, baseRadius: 2.0, topRadius: 1.0, sail: 4 },
  shed: { width: 2.5, depth: 3, height: 2.6 },
  kennel: { width: 1.4, depth: 1.2, height: 1.2 },
  pier: { width: 2, length: 12 },
  tree: { min: 7, max: 9 },
  whale: { length: 14, above: 2 },
  islet: { radius: 3.5 },
}

export const ZONES = {
  house: { x: -10, z: 3.5 },
  door: { x: -10, z: 6.6 },
  plaza: { x: -8, z: 8.5 },
  crate: { x: -6.4, z: 6.4 },
  kennel: { x: -15, z: 8.5 },
  mill: { x: -8, z: -8 },
  work: { x: 5, z: 1.5 },
  potShelf: { x: 4.8, z: -9.3 }, // the first cluster of pots
  pier: { x: 6, z: 16.5 },
  pierEnd: { x: 6, z: 28 },
  whale: { x: 26, z: -22 },
  islet: { x: -27, z: -25 },
}

// ------------------------------------------------------------------ paths
// Natural paths (user 2026-12-01: "自然一点，别这么呆愣愣的"): each path is a
// smooth curve through its points whose width breathes along its length; where
// paths meet, or a dog works, the ground opens into an irregular patch. Paths
// and patches share one colour, so their union reads as one worn sandy area.

/** [points, half width in metres, phase] — a Catmull-Rom curve through the points. */
const PATH_LINES = [
  [[[-8, 8.4], [-5, 7.8], [-1.5, 6.5]], 0.85, 0.3], // door -> crossroads
  [[[-1.5, 6.5], [-4.2, 3], [-5.3, -1.5], [-5.6, -5.3]], 0.7, 1.7], // -> mill
  [[[-1.5, 6.5], [0.6, 3.4], [3.2, 1.8], [4.8, 1.4]], 0.8, 2.9], // -> garden
  [[[4.8, 1.4], [8.5, 0.6], [12, 1.6]], 0.65, 4.1], // garden -> sheds
  [[[4.8, 1.4], [4.0, -2.6], [4.8, -6.6]], 0.65, 5.3], // garden -> pot shelf
  [[[-1.5, 6.5], [0.8, 10.6], [4.2, 13.4], [6, 16.4]], 0.75, 0.9], // -> pier
]
/** [x, z, radius, phase]: crossroads, the garden's working ground, the mill door. */
const PATCHES = [[-1.5, 6.5, 2.0, 0.7], [4.8, 1.4, 2.3, 2.2], [-5.6, -5.4, 1.2, 3.6]]

const wave = (s, phase) => 1 + 0.2 * Math.sin(s * 0.85 + phase) + 0.1 * Math.sin(s * 2.1 + phase * 1.7)

function catmull(points, step = 0.25) {
  const out = []
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(i - 1, 0)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(i + 2, points.length - 1)]
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step))
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(points[points.length - 1])
  return out
}

/** Every path as a list of centre samples { x, z, hw } (hw = local half width). */
export const PATH_RIBBONS = PATH_LINES.map(([points, width, phase]) => {
  let s = 0
  return catmull(points).map(([x, z], i, all) => {
    if (i) s += Math.hypot(x - all[i - 1][0], z - all[i - 1][1])
    return { x, z, hw: width * wave(s, phase) }
  })
})
/** Open patches, including a round end on every path, as { x, z, r, phase }. */
export const PATH_PATCHES = [
  ...PATCHES.map(([x, z, r, phase]) => ({ x, z, r, phase })),
  ...PATH_RIBBONS.flatMap((ribbon, i) => [ribbon[0], ribbon[ribbon.length - 1]]
    .map((p, k) => ({ x: p.x, z: p.z, r: p.hw * 1.15, phase: i * 1.3 + k * 2.1 }))),
]
/** Radius of a patch at angle t: a lumpy circle. */
export function patchRadius(patch, t) {
  return patch.r * (1 + 0.12 * Math.sin(3 * t + patch.phase) + 0.07 * Math.sin(5 * t + patch.phase * 2.3))
}
/** Distance (metres) from (x, z) to the nearest path or patch edge; < 0 on the path. */
export function pathDistance(x, z) {
  let best = Infinity
  for (const p of PATH_PATCHES) {
    const dx = x - p.x, dz = z - p.z
    if (Math.abs(dx) > best + p.r * 1.2 || Math.abs(dz) > best + p.r * 1.2) continue
    best = Math.min(best, Math.hypot(dx, dz) - patchRadius(p, Math.atan2(dz, dx)))
  }
  for (const ribbon of PATH_RIBBONS) {
    for (let i = 1; i < ribbon.length; i++) {
      const a = ribbon[i - 1], b = ribbon[i]
      const ex = b.x - a.x, ez = b.z - a.z, len2 = ex * ex + ez * ez
      const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / len2))
      const d = Math.hypot(x - a.x - ex * t, z - a.z - ez * t) - (a.hw + (b.hw - a.hw) * t)
      if (d < best) best = d
    }
  }
  return best
}

// ------------------------------------------------------------------ beds
// Four soft, slightly lumpy beds scattered round the garden ground, each its own
// size and angle (no 2 × 2 grid). `rot` turns the bed about y the way three.js does.
const BEDS = [
  { x: 0.6, z: -1.3, rot: 0.32, w: 3.8, d: 2.4, phase: 0.4 },
  { x: 8.6, z: -2.5, rot: -0.22, w: 4.2, d: 2.6, phase: 1.9 },
  { x: 8.6, z: 4.7, rot: 0.26, w: 4.0, d: 2.5, phase: 3.1 },
  { x: 3.5, z: 6.4, rot: -0.38, w: 3.6, d: 2.3, phase: 4.6 },
]
export const BED_COUNT = BEDS.length

/** Centre of flower bed i. */
export function bedSlot(i) {
  const { x, z } = BEDS[i]
  return { x, z }
}
/** Bed i's size and angle (for building it). */
export function bedShape(i) {
  const { w, d, rot } = BEDS[i]
  return { w, d, rot }
}
/** Bed-local -> world (three.js rotation about y). */
export function bedToWorld(i, lx, lz) {
  const { x, z, rot } = BEDS[i], c = Math.cos(rot), s = Math.sin(rot)
  return { x: x + lx * c + lz * s, z: z - lx * s + lz * c }
}
export function bedToLocal(i, wx, wz) {
  const { x, z, rot } = BEDS[i], c = Math.cos(rot), s = Math.sin(rot)
  const dx = wx - x, dz = wz - z
  return [dx * c - dz * s, dx * s + dz * c]
}
/** Bed i's outline in bed-local metres (48 points, counter-clockwise in x/z), shrunk by `inset`. */
export function bedOutline(i, inset = 0) {
  const { w, d, phase } = BEDS[i]
  const a = w / 2, b = d / 2, n = 2.6, N = 48
  const raw = Array.from({ length: N }, (_, k) => {
    const t = (k / N) * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t)
    const r = (Math.abs(c / a) ** n + Math.abs(s / b) ** n) ** (-1 / n) * (1 + 0.05 * Math.sin(2 * t + phase) + 0.035 * Math.sin(3 * t + phase * 1.6))
    return [r * c, r * s]
  })
  if (!inset) return raw
  return raw.map(([x, z], k) => {
    const [px, pz] = raw[(k + N - 1) % N], [nx, nz] = raw[(k + 1) % N]
    const tx = nx - px, tz = nz - pz, len = Math.hypot(tx, tz)
    return [x - (tz / len) * inset, z + (tx / len) * inset] // inward normal of a CCW loop
  })
}
const outlines = BEDS.map((_, i) => bedOutline(i))
/** Signed distance (metres) from world (x, z) to bed i's edge; < 0 inside. */
export function bedDistance(i, wx, wz) {
  const [x, z] = bedToLocal(i, wx, wz)
  if (Math.hypot(x, z) > BEDS[i].w) return Math.hypot(x, z) - BEDS[i].w / 2 - 0.3 // far: cheap bound
  const poly = outlines[i]
  let best = Infinity, inside = false
  for (let k = 0, j = poly.length - 1; k < poly.length; j = k++) {
    const [ax, az] = poly[j], [bx, bz] = poly[k]
    if ((bz > z) !== (az > z) && x < ((ax - bx) * (z - bz)) / (az - bz) + bx) inside = !inside
    const ex = bx - ax, ez = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)))
    best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t))
  }
  return inside ? -best : best
}
/** Where a dog stands to work at bed i: just outside it, on the side facing the garden ground. */
export function bedSpot(i) {
  const at = BEDS[i], g = ZONES.work
  const len = Math.hypot(g.x - at.x, g.z - at.z), ux = (g.x - at.x) / len, uz = (g.z - at.z) / len
  let r = 0
  while (bedDistance(i, at.x + ux * r, at.z + uz * r) < 0.55) r += 0.05
  return { x: at.x + ux * r, z: at.z + uz * r }
}
/** Where bed i's name sign stands (world), beside the dog's spot. */
export function bedPost(i) {
  const at = BEDS[i], spot = bedSpot(i)
  const t = Math.atan2(spot.z - at.z, spot.x - at.x) + 0.75
  let r = 0
  while (bedDistance(i, at.x + Math.cos(t) * r, at.z + Math.sin(t) * r) < 0.35) r += 0.05
  return { x: at.x + Math.cos(t) * r, z: at.z + Math.sin(t) * r }
}

export const POTS_PER_ROW = 10
// Pots stand loose in the grass (user 2026-12-01: loosen the shelf too): every
// ten gather in a cluster, laid out like sunflower seeds with a little jitter.
// The first cluster sits round the end of the pot path, the others nearby.
export const POT_CLUSTERS = [[4.8, -9.3], [1.0, -8.5], [8.6, -8.6], [2.6, -12.4]]
const GOLDEN = Math.PI * (3 - Math.sqrt(5))
/** Pot i: its place in the grass and its size (0.85 to 1.15). */
export function potSlot(i) {
  const c = Math.min(Math.floor(i / POTS_PER_ROW), POT_CLUSTERS.length - 1), k = i % POTS_PER_ROW
  const [cx, cz] = POT_CLUSTERS[c]
  const r = 0.56 * Math.sqrt(k + 0.5) + 0.08 * Math.sin(i * 7.3)
  const t = k * GOLDEN + c * 1.1 + 0.18 * Math.sin(i * 3.7)
  return { x: cx + Math.cos(t) * r, z: cz + Math.sin(t) * r, size: 1 + 0.15 * Math.sin(i * 5.1 + 0.6) }
}

const SHEDS = [[14.5, -4], [14.5, 1.5], [14.5, 7], [12, 10.5]]
export const MAX_SHEDS = SHEDS.length
/** Shed i along the right shore (the last one also holds "other apps"). */
export function shedSlot(i) {
  const [x, z] = SHEDS[Math.min(i, SHEDS.length - 1)]
  return { x, z }
}
/** Where a dog stands in front of shed i (its door faces the work area, −x). */
export function shedSpot(i) {
  const { x, z } = shedSlot(i)
  return { x: x - 2.4, z }
}

export const SPOTS = {
  door: { x: -9.2, z: 7.6 },
  mill: { x: -5.4, z: -6.4 },
  pier: { x: 6, z: 17.5 },
  kennel: { x: -13.4, z: 8.6 },
  crate: { x: -6.4, z: 7.6 },
  work: { x: 5, z: 1.5 },
}

export const TREES = [[-14, -6, 8], [-12, -13, 9], [-4, -15, 8.5], [5, -15.5, 8], [12, -12, 9], [16, -6, 7], [-16, 1, 7.5], [-2.5, -12.5, 7]]
export const ROCKS = [[-15.5, -1.5, 3], [9.5, 14, 2.5], [-3, -16.5, 2.6]]

/** The default camera frames the work area and the door (where the lead waits), about 26 m wide. */
export const DEFAULT_VIEW = { target: { x: -1.5, z: 3 }, width: 26 }
