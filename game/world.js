/**
 * Puppy Workbench — the island and its interactive places, to scale (layout.js).
 */
import {
  ISLAND, SEA_Y, SHORE_HARMONICS, SHORE_SLOPE, SIZES, ZONES, TREES, ROCKS,
  bedSlot, bedShape, bedOutline, bedPost, bedToLocal, BED_COUNT, potSlot, shedSlot, MAX_SHEDS, POTS_PER_ROW,
  PATH_RIBBONS, PATH_PATCHES, patchRadius,
} from './layout.js'
import { createAmbient, paintWaterline } from './ambient.js'

const COLORS = {
  sea: 0x52a4af, sand: 0xe7d5a9, grass: 0x8ba55b, path: 0xe6d9b6, pathEdge: 0xcfc995,
  plaster: 0xf1ede2, roof: 0xaa594b, cap: 0x777e74, canvas: 0xf0e5cb,
  timber: 0xc1a17a, timberEdge: 0x997953, timberLight: 0xd7b990,
  soil: 0x695141, clay: 0xb67e5a, stone: 0xbab6a7, stoneEdge: 0x9c998a,
  leaf: 0x6d8954, rock: 0x929b93, dark: 0x4a3c32, light: 0xffd897,
}
const WOOD = [0xb99c75, 0xc4a47c, 0xccad84, 0xc8a883, 0xbe9c72]
function islandGround(THREE, turf, waterLevel) {
  const rings = [
    [ISLAND.grass + 0.08, 0, COLORS.grass, 0],
    [ISLAND.grass + 0.36, -0.095, 0xbcbd7c, 0.16],
    [ISLAND.grass + 0.69, -0.155, COLORS.sand, 0.27],
    [ISLAND.sand - 0.42, SEA_Y + 0.42 * SHORE_SLOPE, COLORS.sand, 1],
    [ISLAND.sand + 0.50, SEA_Y - 0.50 * SHORE_SLOPE, 0xdfcca3, 1],
    [ISLAND.sand + 5.0, SEA_Y - 1.35, 0xc6bc98, 1],
  ]
  const segments = 144
  const positions = [0, 0, 0], indices = []
  const tint = new THREE.Color()
  const colors = [turf.r, turf.g, turf.b]
  rings.forEach(([radius, height, color, irregularity], ring) => {
    for (let j = 0; j < segments; j++) {
      const a = j * Math.PI * 2 / segments
      const shore = SHORE_HARMONICS.reduce((offset, [frequency, phase, amplitude]) =>
        offset + Math.sin(frequency * a + phase) * amplitude, 0)
      const r = radius + shore * irregularity
      positions.push(r * Math.sin(a), height, r * Math.cos(a))
      tint.setHex(color).multiplyScalar(1 + Math.sin(21 * a + ring * 0.9) * 0.021 * irregularity)
      colors.push(tint.r, tint.g, tint.b)
      const current = 1 + ring * segments + j
      const next = 1 + ring * segments + (j + 1) % segments
      if (ring === 0) indices.push(0, current, next)
      else indices.push(current - segments, current, next, current - segments, next, next - segments)
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  // Keep the flat turf's lighting identical to the leaves, through the last flat vertex.
  const normals = geometry.getAttribute('normal')
  for (let i = 0; i <= segments; i++) normals.setXYZ(i, 0, 1, 0)
  const material = new THREE.MeshLambertMaterial({ vertexColors: true })
  paintWaterline(material, waterLevel, true)
  const ground = new THREE.Mesh(geometry, material)
  ground.receiveShadow = true
  return ground
}

export function buildWorld(THREE, scene) {
  const mats = new Map()
  const mat = (color) => {
    if (!mats.has(color)) mats.set(color, new THREE.MeshLambertMaterial({ color, flatShading: true }))
    return mats.get(color)
  }
  const box = (w, h, d, color, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color))
    m.position.set(x, y, z)
    m.castShadow = m.receiveShadow = true
    parent.add(m)
    return m
  }
  const cyl = (rt, rb, h, color, x, y, z, parent = scene, seg = 16) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color))
    m.position.set(x, y, z)
    m.castShadow = m.receiveShadow = true
    parent.add(m)
    return m
  }
  const group = (x, z, parent = scene) => {
    const g = new THREE.Group()
    g.position.set(x, 0, z)
    parent.add(g)
    return g
  }
  const unitBox = new THREE.BoxGeometry(1, 1, 1)
  const boards = (specs, parent) => {
    const m = new THREE.InstancedMesh(unitBox, mat(0xffffff), specs.length)
    const pose = new THREE.Object3D()
    const tint = new THREE.Color()
    specs.forEach(([x, y, z, w, h, d, color], i) => {
      pose.position.set(x, y, z)
      pose.scale.set(w, h, d)
      pose.updateMatrix()
      m.setMatrixAt(i, pose.matrix)
      m.setColorAt(i, tint.setHex(color))
    })
    m.castShadow = m.receiveShadow = true
    parent.add(m)
  }
  const profile = (points, depth, color, parent) => {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), mat(color))
    m.position.z = -depth / 2
    m.castShadow = m.receiveShadow = true
    parent.add(m)
  }
  const gable = (parent, width, depth, eave, ridge, wall, roof, overhang, thickness) => {
    const half = width / 2
    const peak = ridge - thickness
    const edge = eave - (peak - eave) * overhang / half
    const span = half + overhang
    profile([[-half, 0], [half, 0], [half, eave], [0, peak], [-half, eave]], depth, wall, parent)
    profile([[-span, edge], [0, peak], [span, edge], [span, edge + thickness],
      [0, ridge], [-span, edge + thickness]], depth + 2 * overhang, roof, parent)
  }
  const litGlass = new THREE.MeshBasicMaterial({ color: COLORS.light })
  const window = (parent, w, h, x, y, z) => {
    box(w + 0.16, h + 0.16, 0.12, COLORS.timberEdge, x, y, z, parent)
    const glass = box(w, h, 0.04, COLORS.light, x, y, z + 0.065, parent)
    glass.material = litGlass
    glass.castShadow = false
    boards([
      [x, y, z + 0.092, 0.046, h, 0.035, COLORS.timber],
      [x, y, z + 0.093, w, 0.046, 0.035, COLORS.timber],
      [x, y - h / 2 - 0.083, z + 0.045, w + 0.26, 0.085, 0.23, COLORS.plaster],
    ], parent)
  }
  const labels = []   // { key, text, anchor: Object3D, dy }
  const label = (key, text, anchor, dy) => labels.push({ key, text, anchor, dy })
  const picks = []    // Object3D with userData.pick = { kind, key }
  const pick = (obj, kind, key) => { obj.userData.pick = { kind, key }; picks.push(obj); return obj }

  // ---- ground: sea, sand, grass
  const waterLevel = { value: SEA_Y }
  const turf = new THREE.Color(COLORS.grass)
  const seaMaterial = new THREE.MeshLambertMaterial({ color: COLORS.sea, transparent: true })
  const sea = new THREE.Mesh(new THREE.CircleGeometry(160, 64), seaMaterial)
  sea.rotation.x = -Math.PI / 2
  sea.position.y = SEA_Y
  sea.receiveShadow = true
  sea.renderOrder = -1 // Write the water depth before rendering transparent scenery and effects.
  scene.add(sea)
  scene.add(islandGround(THREE, turf, waterLevel))

  // paths: curved ribbons whose width breathes, opening into lumpy patches where
  // they meet (layout.js). A slightly greener, wider copy underneath is the worn edge.
  const flatMesh = (positions, color, y) => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.computeVertexNormals()
    const m = new THREE.Mesh(geo, mat(color))
    m.position.y = y
    m.receiveShadow = true
    scene.add(m)
  }
  const pathLayer = (grow, color, y) => {
    const tri = []
    for (const ribbon of PATH_RIBBONS) {
      const side = ribbon.map((p, i) => {
        const a = ribbon[Math.max(i - 1, 0)], b = ribbon[Math.min(i + 1, ribbon.length - 1)]
        const tx = b.x - a.x, tz = b.z - a.z, len = Math.hypot(tx, tz) || 1
        const w = p.hw + grow
        return [[p.x - (tz / len) * w, p.z + (tx / len) * w], [p.x + (tz / len) * w, p.z - (tx / len) * w]]
      })
      for (let i = 1; i < side.length; i++) {
        const [l0, r0] = side[i - 1], [l1, r1] = side[i]
        // wound so the faces point up
        tri.push(l0[0], 0, l0[1], l1[0], 0, l1[1], r0[0], 0, r0[1], l1[0], 0, l1[1], r1[0], 0, r1[1], r0[0], 0, r0[1])
      }
    }
    for (const patch of PATH_PATCHES) {
      const N = 40
      for (let k = 0; k < N; k++) {
        const t0 = (k / N) * 2 * Math.PI, t1 = ((k + 1) / N) * 2 * Math.PI
        const r0 = patchRadius(patch, t0) + grow, r1 = patchRadius(patch, t1) + grow
        tri.push(patch.x, 0, patch.z,
          patch.x + Math.cos(t1) * r1, 0, patch.z + Math.sin(t1) * r1,
          patch.x + Math.cos(t0) * r0, 0, patch.z + Math.sin(t0) * r0)
      }
    }
    flatMesh(tri, color, y)
  }
  pathLayer(0.14, COLORS.pathEdge, 0.028)
  pathLayer(0, COLORS.path, 0.034)

  // ---- the house = you; plaza; crate; kennel
  const H = SIZES.house
  const house = group(ZONES.house.x, ZONES.house.z)
  gable(house, H.width, H.depth, H.eave, H.ridge, COLORS.plaster, COLORS.roof, 0.22, 0.17)
  const front = H.depth / 2
  const doorX = 0.8, threshold = 0.13
  box(H.door.width + 0.17, H.door.height + 0.13, 0.14, COLORS.timberEdge, doorX, H.door.height / 2 + threshold, front + 0.034, house)
  box(H.door.width, H.door.height, 0.08, COLORS.timber, doorX, H.door.height / 2 + threshold, front + 0.078, house)
  box(H.door.width + 0.53, threshold, 0.66, COLORS.stone, doorX, threshold / 2, front + 0.3, house)
  const knob = cyl(0.041, 0.041, 0.058, COLORS.dark, doorX + 0.32, 1.14, front + 0.14, house, 8)
  knob.rotation.x = Math.PI / 2
  boards(Array.from({ length: 3 }, (_, i) => [doorX + (i - 1) * 0.25, H.door.height / 2 + threshold,
    front + 0.12, 0.022, H.door.height - 0.08, 0.013, WOOD[i]]), house)
  window(house, 0.94, 0.97, -1.47, 1.83, front)
  boards([
    [-1.47, 0.45, front + 0.24, 1.48, 0.085, 0.43, COLORS.timberLight],
    ...[-2.02, -0.92].map((x) => [x, 0.21, front + 0.24, 0.12, 0.42, 0.32, COLORS.timberEdge]),
  ], house)
  const sideWall = group(H.width / 2, -0.35, house)
  sideWall.rotation.y = Math.PI / 2
  window(sideWall, 0.78, 0.94, 0, 1.73, 0)
  pick(house, 'place', 'house')
  label('house', '你（小屋）', house, H.ridge + 0.8)
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.08, 24), mat(COLORS.stone))
  plaza.scale.set(SIZES.plaza.width / 4.6, 1, SIZES.plaza.depth / 4.6)
  plaza.position.set(ZONES.plaza.x, 0.04, ZONES.plaza.z)
  plaza.receiveShadow = true
  scene.add(plaza)
  const crate = group(ZONES.crate.x, ZONES.crate.z)
  box(0.86, 0.6, 0.66, COLORS.timberEdge, 0, 0.31, 0, crate)
  boards([
    ...Array.from({ length: 4 }, (_, i) => [(i - 1.5) * 0.22, 0.651, 0, 0.209, 0.082, 0.7, WOOD[i]]),
    ...Array.from({ length: 3 }, (_, i) => [0, 0.13 + i * 0.192, 0.337, 0.85, 0.175, 0.023, WOOD[i + 1]]),
    ...[-0.388, 0.388].map((x) => [x, 0.32, 0.35, 0.085, 0.61, 0.035, COLORS.timberLight]),
    ...[-0.425, 0.425].flatMap((x) => [0.11, 0.53].map((y) => [x, y, 0, 0.05, 0.095, 0.69, COLORS.timberLight])),
  ], crate)
  pick(crate, 'place', 'crate')
  const K = SIZES.kennel
  const kennel = group(ZONES.kennel.x, ZONES.kennel.z)
  const kennelEave = 0.83, kennelFront = K.depth / 2
  gable(kennel, K.width, K.depth, kennelEave, K.height, COLORS.timber, COLORS.timberEdge, 0.07, 0.09)
  const opening = [[-0.31, 0.04], [0.31, 0.04], [0.31, 0.56], [0.2, 0.72], [-0.2, 0.72], [-0.31, 0.56]]
  const kennelPortal = group(0, kennelFront + 0.011, kennel)
  profile(opening, 0.025, COLORS.dark, kennelPortal)
  boards([
    ...[-1, 1].flatMap((s) => [0.37, 0.52, 0.65].map((x, i) => [s * x, 0.415, kennelFront, 0.015, 0.83, 0.02, WOOD[i]])),
    ...[-1, 1].map((s) => [s * 0.34, 0.32, kennelFront + 0.018, 0.06, 0.58, 0.075, COLORS.timberLight]),
    [0, 0.05, kennelFront + 0.035, 0.69, 0.07, 0.15, COLORS.timberEdge],
  ], kennel)
  pick(kennel, 'place', 'kennel')
  label('kennel', '狗窝', kennel, K.height + 0.6)

  // ---- flower beds = the four most-used folders
  // Soft, slightly lumpy beds, each its own size and angle (layout.js BEDS).
  // Not fenced in (user 2026-12-01): dug soil straight in the grass, a low mound
  // in three steps from dry edge to dark wet middle.
  const B = SIZES.bed
  const outlineShape = (i, inset, Kind = THREE.Shape) => new Kind(bedOutline(i, inset).map(([x, z]) => new THREE.Vector2(x, -z)))
  /** Extrude a plan shape (optionally with a hole) upwards from y0 to y1. */
  const flat = (shape, hole, y0, y1, color, parent) => {
    if (hole) shape.holes.push(hole)
    const geo = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false })
    geo.rotateX(-Math.PI / 2) // shape y -> world -z, extrusion -> up
    const m = new THREE.Mesh(geo, mat(color))
    m.position.y = y0
    m.castShadow = m.receiveShadow = true
    parent.add(m)
    return m
  }
  const beds = []
  for (let i = 0; i < BED_COUNT; i++) {
    const at = bedSlot(i), shape = bedShape(i)
    const g = group(at.x, at.z)
    g.rotation.y = shape.rot
    for (const [inset, y1, color] of [[0, 0.05, 0x8a7158], [0.12, 0.1, 0x765c49], [0.24, B.height, COLORS.soil]]) {
      flat(outlineShape(i, inset), null, 0, y1, color, g)
    }
    // the name sign stands beside where the dog works, square to the camera
    const where = bedPost(i), [lx, lz] = bedToLocal(i, where.x, where.z)
    const post = new THREE.Group()
    post.position.set(lx, 0, lz)
    post.rotation.y = -shape.rot
    g.add(post)
    box(0.1, 1.1, 0.1, COLORS.timber, 0, 0.55, 0, post)
    box(0.8, 0.4, 0.06, COLORS.plaster, 0, 1.05, 0, post)
    const flowers = new THREE.Group()
    g.add(flowers)
    const bed = { index: i, group: g, post, flowers, shape, station: null, writes: new Set() }
    pick(g, 'bed', String(i))
    beds.push(bed)
  }

  // ---- pots = the other folders, one pot each, standing loose in the grass
  const potsGroup = group(0, 0)
  const pots = []
  const pileAnchor = new THREE.Object3D()
  scene.add(pileAnchor)
  label('pots', '其他文件夹（一盆一个）', pileAnchor, 1.6)

  // ---- windmill = running commands
  const M = SIZES.mill
  const mill = group(ZONES.mill.x, ZONES.mill.z)
  const plinth = 0.69
  const towerBase = M.baseRadius - 0.13
  const taper = (towerBase - M.topRadius) / (M.tower - plinth)
  cyl(M.baseRadius, M.baseRadius, 0.16, COLORS.stoneEdge, 0, 0.08, 0, mill, 12)
  cyl(M.baseRadius - 0.09, M.baseRadius - 0.04, 0.40, COLORS.stone, 0, 0.35, 0, mill, 12)
  cyl(M.baseRadius - 0.045, M.baseRadius - 0.025, 0.15, 0xcac4b6, 0, plinth - 0.075, 0, mill, 12)
  cyl(M.topRadius, towerBase, M.tower - plinth, COLORS.plaster, 0, (M.tower + plinth) / 2, 0, mill, 12)
  cyl(M.topRadius + 0.13, M.topRadius + 0.14, 0.16, COLORS.timberEdge, 0, M.tower + 0.01, 0, mill, 12)
  cyl(0.17, M.topRadius + 0.14, 0.68, COLORS.cap, 0, M.tower + 0.42, 0, mill, 12)
  const towerFace = group(0, towerBase + 0.026, mill)
  towerFace.position.y = plinth
  towerFace.rotation.x = -Math.atan(taper)
  box(0.87, 1.72, 0.14, COLORS.timberEdge, 0, 0.86, 0, towerFace)
  box(0.69, 1.56, 0.08, COLORS.timber, 0, 0.79, 0.062, towerFace)
  box(0.09, 0.045, 0.04, COLORS.dark, 0.2, 0.82, 0.114, towerFace)
  boards(Array.from({ length: 4 }, (_, i) => [0, (i + 0.5) * 0.172, M.baseRadius + 0.05 - i * 0.13,
    1.02 - i * 0.045, 0.172, 0.36, i % 2 ? 0xcac4b6 : COLORS.stone]), mill)
  window(towerFace, 0.39, 0.61, 0, 4.48, 0)
  // The tower tapers, so it is widest where the sails sweep lowest. Stand the
  // sails clear of the wall and the window there (window juts ~0.16 m out), or
  // the window pokes through the turning sails instead of hiding behind them.
  const hubY = M.tower - 0.6
  const wallAt = (y) => towerBase - taper * (y - plinth)
  const hubZ = wallAt(hubY - M.sail) + 0.25
  const hub = new THREE.Group()
  hub.position.set(0, hubY, hubZ)
  mill.add(hub)
  // the axle runs from inside the wall out past the sails
  const axleBack = wallAt(hubY) - 0.1 - hubZ, axleFront = 0.355
  const axle = cyl(0.23, 0.25, axleFront - axleBack, COLORS.timberEdge, 0, 0, (axleFront + axleBack) / 2, hub, 10)
  axle.rotation.x = Math.PI / 2
  const sails = new THREE.Group()
  hub.add(sails)
  for (let k = 0; k < 4; k++) {
    const arm = new THREE.Group()
    arm.rotation.z = (k * Math.PI) / 2
    sails.add(arm)
    const panel = group(0, 0.038, arm)
    profile([[0, 0.72], [0.19, 0.72], [0.86, M.sail - 0.07], [0, M.sail - 0.07]], 0.045, COLORS.canvas, panel)
    const topWidth = 1.02, start = 0.62
    const rimLength = Math.hypot(topWidth - 0.26, M.sail - start)
    const rim = box(0.07, rimLength, 0.085, COLORS.timberLight, (topWidth + 0.26) / 2, (M.sail + start) / 2, 0.085, arm)
    rim.rotation.z = -Math.atan2(topWidth - 0.26, M.sail - start)
    const lattice = [[0, M.sail / 2, 0.088, 0.14, M.sail, 0.12, COLORS.timberLight]]
    for (let i = 0; i <= 6; i++) {
      const p = i / 6, width = 0.26 + p * (topWidth - 0.26)
      lattice.push([width / 2, start + p * (M.sail - start), 0.082, width, 0.049, 0.065, COLORS.timberLight])
    }
    boards(lattice, arm)
  }
  mill.rotation.y = 0.5
  pick(mill, 'place', 'mill')
  label('mill', '风车（跑命令）', mill, M.tower + 2)

  // ---- sheds = apps on this computer, one each
  const S = SIZES.shed
  const sheds = []
  for (let i = 0; i < MAX_SHEDS; i++) {
    const at = shedSlot(i)
    const g = group(at.x, at.z)
    const w = S.width / 2, d = S.depth / 2
    const high = S.height - 0.16, low = S.height - 0.52
    profile([[-w, 0], [w, 0], [w, low], [-w, high]], S.depth, COLORS.timberEdge, g)
    const cladding = []
    for (const s of [-1, 1]) {
      for (let k = 0; k < 10; k++) {
        const x = ((k + 0.5) / 10 - 0.5) * S.width
        const h = high + (low - high) * (x + w) / S.width
        cladding.push([x, h / 2, s * d, S.width / 10 - 0.012, h, 0.036, WOOD[(k + i) % WOOD.length]])
      }
      const h = s < 0 ? high : low
      for (let k = 0; k < 12; k++) {
        const z = ((k + 0.5) / 12 - 0.5) * S.depth
        cladding.push([s * w, h / 2, z, 0.034, h, S.depth / 12 - 0.013, WOOD[(k + i + 2) % WOOD.length]])
      }
      for (const x of [-w, w]) {
        const postHeight = x < 0 ? high : low
        cladding.push([x, postHeight / 2, s * d, 0.086, postHeight, 0.086, COLORS.timberLight])
      }
    }
    const roof = group(0, 0, g)
    roof.position.y = (high + low) / 2 + 0.068
    roof.rotation.z = -Math.atan2(high - low, S.width)
    const roofWidth = Math.hypot(S.width, high - low) + 0.24
    const roofDepth = S.depth + 0.25
    box(roofWidth, 0.11, roofDepth, COLORS.timberEdge, 0, -0.015, 0, roof)
    boards(Array.from({ length: 12 }, (_, k) => [0, 0.045, (k - 5.5) * roofDepth / 12,
      roofWidth, 0.044, roofDepth / 12 - 0.012, WOOD[(k + i) % WOOD.length]]), roof)
    cladding.push([-w - 0.026, 0.96, 0, 0.09, 1.98, 1.28, COLORS.timberLight])
    cladding.push([-w - 0.035, 0.045, 0, 0.16, 0.09, 1.26, COLORS.timberEdge])
    boards(cladding, g)
    const door = box(0.06, 1.86, 1.08, COLORS.dark, -w - 0.056, 0.98, 0, g)
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.8), new THREE.MeshBasicMaterial({ color: COLORS.light, transparent: true, opacity: 0 }))
    glow.position.set(-w - 0.09, 0.98, 0)
    glow.rotation.y = -Math.PI / 2
    g.add(glow)
    g.visible = false
    g.scale.setScalar(0.001)
    const shed = { index: i, group: g, door, glow, name: null }
    pick(g, 'shed', String(i))
    sheds.push(shed)
  }

  // ---- pier = the internet
  const P = SIZES.pier
  const pier = group(ZONES.pier.x, ZONES.pier.z)
  const piling = mat(COLORS.timber).clone()
  paintWaterline(piling, waterLevel)
  const deck = Array.from({ length: 27 }, (_, i) => [0, -0.015, (i + 0.5) * P.length / 27 - 0.5,
    P.width - (i % 3) * 0.013, 0.13, P.length / 27 - 0.019, WOOD[i % WOOD.length]])
  for (const x of [-0.74, 0.74]) deck.push([x, -0.13, P.length / 2 - 0.5, 0.2, 0.19, P.length, COLORS.timberEdge])
  for (const z of [0.24, 2.9, 5.55, 8.2, 10.95]) {
    deck.push([0, -0.25, z, P.width, 0.18, 0.21, COLORS.timberEdge])
    for (const x of [-0.83, 0.83]) cyl(0.115, 0.15, 1.63, COLORS.timber, x, -0.66, z, pier, 8).material = piling
  }
  boards(deck, pier)
  pick(pier, 'place', 'pier')
  label('pier', '码头（上网）', pier, 1.2)

  // ---- trees and rocks (scenery, mostly at the back)
  const trees = []
  for (const [x, z, h] of TREES) {
    const g = group(x, z)
    trees.push(g)
    cyl(0.22, 0.33, h * 0.31, COLORS.timberEdge, 0, h * 0.155, 0, g, 6)
    const needles = [0x476d50, 0x537e54, 0x6d9058, 0x91a465]
    for (let k = 0; k < needles.length; k++) {
      const r = (2.15 - k * 0.44) * (h / 8)
      const c = new THREE.Mesh(new THREE.ConeGeometry(r, h * 0.34, 7), mat(needles[k]))
      c.position.y = h * (0.35 + k * 0.16)
      c.rotation.y = k * 0.20 + x
      c.castShadow = true
      g.add(c)
    }
  }
  for (const [x, z, s] of ROCKS) {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(s / 2, 0), mat(COLORS.rock))
    r.position.set(x, s * 0.3, z)
    r.scale.set(1.2, 0.8, 1)
    r.castShadow = r.receiveShadow = true
    scene.add(r)
  }
  const tidalRock = mat(COLORS.rock).clone()
  paintWaterline(tidalRock, waterLevel)
  for (const [x, z, size, angle] of [[11.4, 18.9, 1.8, 0.5], [12.5, 18.55, 0.9, 1.1], [-18, 12.8, 1.5, 0.9]]) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(size / 2, 0), tidalRock)
    rock.position.set(x, SEA_Y - size * 0.16, z)
    rock.scale.set(1.2, 0.8, 1)
    rock.rotation.y = angle
    rock.castShadow = rock.receiveShadow = true
    scene.add(rock)
  }

  // ---- the far islet = cloud services
  const islet = group(ZONES.islet.x, ZONES.islet.z)
  const isletBase = cyl(SIZES.islet.radius, SIZES.islet.radius + 0.5, 1.2, COLORS.grass, 0, SEA_Y + 0.4, 0, islet, 36)
  isletBase.material = isletBase.material.clone()
  paintWaterline(isletBase.material, waterLevel)
  const isletShelf = cyl(SIZES.islet.radius + 0.32, SIZES.islet.radius + 5.1, 1.26, 0xdfcca3, 0, SEA_Y - 0.77, 0, islet, 36)
  isletShelf.castShadow = false
  // a small lighthouse: stone footing, banded tapered tower, gallery, lit lantern, red cap
  let lighthouseTop
  {
    const isletTop = SEA_Y + 1.0
    cyl(0.98, 1.08, 0.36, COLORS.stone, 0, isletTop + 0.18, 0, islet, 12)
    const towerBase = isletTop + 0.36, bandH = 1.0, bands = 4, rBottom = 0.78, rTop = 0.5
    for (let i = 0; i < bands; i++) {
      const r0 = rBottom + (rTop - rBottom) * (i / bands), r1 = rBottom + (rTop - rBottom) * ((i + 1) / bands)
      cyl(r1, r0, bandH, i % 2 ? COLORS.roof : COLORS.plaster, 0, towerBase + bandH * (i + 0.5), 0, islet, 12)
    }
    const towerTop = towerBase + bandH * bands
    // door and a small window face the main island
    const front = group(0, 0, islet)
    front.rotation.y = Math.atan2(-ZONES.islet.x, -ZONES.islet.z)
    box(0.34, 0.62, 0.08, COLORS.timber, 0, towerBase + 0.31, rBottom - 0.02, front)
    const lightWindow = box(0.16, 0.26, 0.06, COLORS.light, 0, towerBase + 2.5, 0.6, front)
    lightWindow.material = litGlass
    lightWindow.castShadow = false
    cyl(0.74, 0.74, 0.1, COLORS.cap, 0, towerTop + 0.05, 0, islet, 14)
    const rail = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.025, 4, 20), mat(COLORS.dark))
    rail.rotation.x = Math.PI / 2
    rail.position.y = towerTop + 0.34
    islet.add(rail)
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI * 2 / 10
      box(0.03, 0.3, 0.03, COLORS.dark, Math.sin(a) * 0.68, towerTop + 0.2, Math.cos(a) * 0.68, islet).castShadow = false
    }
    const lantern = cyl(0.36, 0.36, 0.56, COLORS.light, 0, towerTop + 0.38, 0, islet, 8)
    lantern.material = litGlass
    lantern.castShadow = false
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4
      box(0.04, 0.56, 0.04, COLORS.dark, Math.sin(a) * 0.37, towerTop + 0.38, Math.cos(a) * 0.37, islet).castShadow = false
    }
    cyl(0.06, 0.54, 0.46, COLORS.roof, 0, towerTop + 0.89, 0, islet, 12)
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), mat(COLORS.dark))
    finial.position.y = towerTop + 1.16
    islet.add(finial)
    lighthouseTop = towerTop + 1.5
  }
  pick(islet, 'place', 'islet')
  label('islet', '小浮岛（云端服务）', islet, lighthouseTop)

  const updateAmbient = createAmbient(THREE, scene, { trees, sea, turf, waterLevel })

  // ---------------------------------------------------------------- dynamic parts
  const flowerColors = [0xf2b8c6, 0xf5d77a, 0xffffff, 0xc9b6e4]
  function addFlower(bed, writeId) {
    const k = bed.writes.size
    if (k >= 18 || bed.writes.has(writeId)) return null
    bed.writes.add(writeId)
    const f = new THREE.Group()
    // a 6 x 3 grid squeezed to stay inside the bed's soft outline
    const col = k % 6, row = Math.floor(k / 6), { w, d } = bed.shape
    f.position.set((-1 + col * 0.4) * (w / 2 - 0.3) * 0.68, B.height, (row - 1) * (d / 2 - 0.3) * 0.68)
    cyl(0.03, 0.03, 0.45, 0x6b8f5a, 0, 0.22, 0, f, 5)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mat(flowerColors[k % 4]))
    head.position.y = 0.48
    f.add(head)
    bed.flowers.add(f)
    return f
  }

  return {
    THREE, labels, picks, beds, sheds, pots, crate, house, mill, sails, kennel, pier, islet,
    update: updateAmbient,
    anchor(name) {
      const z = ZONES[name]
      return z ? new THREE.Vector3(z.x, 0, z.z) : null
    },
    addFlower,
    resetFlowers(bed) {
      const old = bed.flowers
      bed.flowers = new THREE.Group()
      bed.group.add(bed.flowers)
      bed.writes.clear()
      return old
    },
    /** Reuse pot slots, animating pots as their occupancy changes. */
    setPots(ids, animate) {
      ids.forEach((id, i) => {
        let pot = pots[i]
        if (!pot) {
          const at = potSlot(i)
          const g = group(at.x, at.z, potsGroup)
          const body = new THREE.Group() // sized per pot; the ring keeps its size
          body.scale.setScalar(at.size)
          body.rotation.y = i * 2.1
          g.add(body)
          const { radius, height } = SIZES.pot
          cyl(radius - 0.024, radius * 0.75, height, COLORS.clay, 0, height / 2, 0, body, 10)
          cyl(radius, radius, 0.072, 0xc08a67, 0, 0.01 + height, 0, body, 10)
          cyl(radius - 0.052, radius - 0.052, 0.018, COLORS.soil, 0, 0.055 + height, 0, body, 10)
          const plant = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), mat(COLORS.leaf))
          plant.position.y = SIZES.pot.height + 0.18
          plant.scale.set(1, 0.8 + 0.25 * ((i * 0.37) % 1), 1)
          body.add(plant)
          const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 20), new THREE.MeshBasicMaterial({ color: COLORS.light, transparent: true, opacity: 0 }))
          ring.rotation.x = -Math.PI / 2
          ring.position.y = 0.04
          g.add(ring)
          g.scale.setScalar(0.001)
          pot = { index: i, group: g, ring, station: null }
          pick(g, 'pot', String(i))
          pots[i] = pot
        }
        if (pot.station === null) animate(pot.group, true)
        pot.station = id
      })
      for (const pot of pots.slice(ids.length)) {
        if (pot.station === null) continue
        pot.station = null
        animate(pot.group, false)
      }
      pileAnchor.position.set(ZONES.potShelf.x, 0.6, ZONES.potShelf.z)
    },
  }
}
