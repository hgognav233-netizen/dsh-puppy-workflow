import {
  ISLAND, SEA_Y, SHORE_HARMONICS, SHORE_SLOPE, SIZES, ZONES, TREES, ROCKS,
  bedDistance, bedPost, BED_COUNT, pathDistance, potSlot, shedSlot, MAX_SHEDS, POTS_PER_ROW,
} from './layout.js'

const TAU = 2 * Math.PI
const CLEARANCE = 0.32 // room for a blade to bend without crossing an edge

function meadowMask() {
  const rectangles = []
  const reserve = ({ x, z }, width, depth) => rectangles.push([x, z, width / 2 + CLEARANCE, depth / 2 + CLEARANCE])
  reserve(ZONES.house, SIZES.house.width + 0.45, SIZES.house.depth + 0.45)
  reserve({ x: ZONES.house.x + 0.8, z: ZONES.house.z + 2.8 }, 1.55, 0.7)
  reserve({ x: ZONES.house.x - 1.47, z: ZONES.house.z + 2.74 }, 1.48, 0.44)
  reserve(ZONES.plaza, SIZES.plaza.width, SIZES.plaza.depth)
  reserve(ZONES.crate, 0.9, 0.7)
  reserve(ZONES.kennel, SIZES.kennel.width + 0.14, SIZES.kennel.depth + 0.14)
  reserve({ x: ZONES.pier.x, z: ZONES.pier.z + SIZES.pier.length / 2 - 0.5 }, SIZES.pier.width, SIZES.pier.length)
  for (let i = 0; i < BED_COUNT; i++) reserve(bedPost(i), 0.8, 0.8)
  for (let i = 0; i < MAX_SHEDS; i++) reserve(shedSlot(i), SIZES.shed.width + 0.65, SIZES.shed.depth + 0.25)
  const circles = [
    [ZONES.mill.x, ZONES.mill.z, SIZES.mill.baseRadius + 0.53],
    ...TREES.map(([x, z]) => [x, z, 0.58]),
    ...ROCKS.map(([x, z, size]) => [x, z, size * 0.54]),
    // the stage's 40 pot slots: grass grows between the pots, not through them
    ...Array.from({ length: 40 }, (_, i) => potSlot(i)).map((p) => [p.x, p.z, 0.32 * p.size + 0.06]),
  ]
  return (x, z) => {
    if (x * x + z * z > (ISLAND.grass - 0.28) ** 2) return false
    if (rectangles.some(([cx, cz, w, d]) => Math.abs(x - cx) < w && Math.abs(z - cz) < d)) return false
    if (circles.some(([cx, cz, r]) => (x - cx) ** 2 + (z - cz) ** 2 < r * r)) return false
    // beds are bare soil in the grass: the grass grows right up to them
    for (let i = 0; i < BED_COUNT; i++) if (bedDistance(i, x, z) < 0.06) return false
    // grass may lean over the worn edge (0.14 m) but not onto the path itself
    return pathDistance(x, z) > 0.06
  }
}

function paintedGeometry(THREE, points, faces, palette) {
  const positions = [], colors = []
  for (const face of faces) {
    for (const index of face) {
      positions.push(...points[index])
      const { r, g, b } = palette[index]
      colors.push(r, g, b)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

// Interpolated lattice noise gives both turf and leaves the same soft patches.
const NOISE_HASH = `
  vec2 sceneryHash(vec2 cell) {
    vec3 p = fract(cell.xyx * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yzx + 33.33);
    return fract((p.xx + p.yz) * p.zy);
  }
`
const MEADOW_PATCH = `${NOISE_HASH}
  float meadowPatch(vec2 point) {
    vec2 p = point * vec2(0.19, 0.30) + vec2(38.1, 41.7);
    vec2 cell = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(sceneryHash(cell).x, sceneryHash(cell + vec2(1, 0)).x, f.x),
               mix(sceneryHash(cell + vec2(0, 1)).x, sceneryHash(cell + 1.0).x, f.x), f.y);
  }
  float turfLight(float variation) {
    return mix(0.94, 1.075, variation);
  }
`

function bendMeadow(material, clock, groundColor, tips) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.ambientTime = clock
    shader.uniforms.meadowGround = { value: groundColor }
    shader.uniforms.meadowTips = { value: tips }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float ambientTime;
        varying vec2 meadowPoint;
        varying float leafHeight;
      `)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 base = instanceMatrix[3].xyz;
        float gust = sin(ambientTime * 1.25 + dot(base.xz, vec2(0.49, 0.29)));
        vec3 wind = vec3(0.016, 0.0, 0.011) * (gust * position.y * position.y);
        vec4 meadowPosition = instanceMatrix * vec4(transformed, 1.0);
        meadowPosition.xyz += wind;
        // Express the offset in instance space for the remaining Three.js chunks.
        transformed.x += dot(instanceMatrix[0].xyz, wind) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
        transformed.z += dot(instanceMatrix[2].xyz, wind) / dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz);
        meadowPoint = (modelMatrix * meadowPosition).xz;
        leafHeight = position.y;
      `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 meadowPoint;
        varying float leafHeight;
        uniform vec3 meadowGround;
        uniform vec3 meadowTips[3];
        ${MEADOW_PATCH}
      `)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float variation = meadowPatch(meadowPoint);
        vec3 root = meadowGround * turfLight(variation);
        #ifdef USE_COLOR
          vec3 tip = diffuseColor.rgb;
        #else
          vec3 tip = mix(meadowTips[0], meadowTips[1], smoothstep(0.15, 0.54, variation));
          tip = mix(tip, meadowTips[2], smoothstep(0.54, 0.86, variation));
        #endif
        diffuseColor.rgb = mix(root, tip, smoothstep(0.04, 1.0, leafHeight));
      `)
      // DoubleSide normally flips back-face normals. Keep both faces lit from above.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;')
  }
}

function tuftGeometry(THREE) {
  const positions = [], indices = []
  for (let leaf = 0; leaf < 3; leaf++) {
    const a = leaf * TAU / 3, x = Math.cos(a), z = Math.sin(a)
    const height = 1 - leaf * 0.10, start = positions.length / 3
    // Three pairs from root to cap. The rounded shoulders taper to a flat tip.
    for (const [reach, level, halfWidth] of [[0.029, 0, 0.047], [0.165, 0.77, 0.079], [0.228, 1, 0.040]]) {
      positions.push(reach * x - halfWidth * z, level * height, reach * z + halfWidth * x,
        reach * x + halfWidth * z, level * height, reach * z - halfWidth * x)
    }
    indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2,
      start + 2, start + 3, start + 4, start + 3, start + 5, start + 4)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function plantMeadow(THREE, scene, clock, isMeadow, groundColor) {
  let state = 0x417105
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const tips = [0x94ab60, 0x9cb16a, 0xa8b875].map((hex) => new THREE.Color(hex))
  const grassMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
  bendMeadow(grassMat, clock, groundColor, tips)
  const tufts = []
  const spacing = 0.27
  const cells = Math.ceil(ISLAND.grass / spacing)
  for (let row = -cells; row < cells; row++) {
    for (let col = -cells; col < cells; col++) {
      const x = (col + 0.13 + random() * 0.74) * spacing
      const z = (row + 0.13 + random() * 0.74) * spacing
      if (isMeadow(x, z)) tufts.push([x, z])
    }
  }
  const grass = new THREE.InstancedMesh(tuftGeometry(THREE), grassMat, tufts.length)
  grass.name = 'Meadow grass'
  grass.receiveShadow = true
  const pose = new THREE.Object3D()
  const tint = new THREE.Color()
  const flowerPatches = []
  tufts.forEach(([x, z], i) => {
    const height = 0.135 + (random() + random()) * 0.056
    const width = 0.85 + random() * 0.23
    pose.position.set(x, 0, z)
    pose.rotation.y = random() * TAU
    pose.scale.set(width, height, width)
    pose.updateMatrix()
    grass.setMatrixAt(i, pose.matrix)
    if (random() < 0.012) flowerPatches.push([x, z, height])
  })
  scene.add(grass)

  // Five flat petals on a slender green stem, packed into a single instance.
  const white = new THREE.Color(0xfff9df), gold = new THREE.Color(0xd9a84d)
  const points = [[-0.026, 0, 0], [0.026, 0, 0], [0, 0.94, 0], [0, 0, -0.026], [0, 0, 0.026], [0, 1, 0]]
  const palette = [groundColor, groundColor, tips[0], groundColor, groundColor, gold]
  const faces = [[0, 1, 2], [3, 4, 2]]
  for (let petal = 0; petal < 5; petal++) {
    const a = petal * TAU / 5
    const i = points.length
    points.push([Math.cos(a - 0.34) * 0.17, 1.025, Math.sin(a - 0.34) * 0.17],
      [Math.cos(a) * 0.27, 1.09, Math.sin(a) * 0.27],
      [Math.cos(a + 0.34) * 0.17, 1.025, Math.sin(a + 0.34) * 0.17])
    palette.push(white, white, white)
    faces.push([5, i + 1, i], [5, i + 2, i + 1])
  }
  const flowerGeometry = paintedGeometry(THREE, points, faces, palette)
  const flowerMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true })
  bendMeadow(flowerMat, clock, groundColor, tips)
  const sprouts = []
  for (const [x, z, height] of flowerPatches) {
    const yellow = random() < 0.34
    for (let i = 0; i < 3; i++) {
      const px = x + (random() - 0.5) * 0.70, pz = z + (random() - 0.5) * 0.70
      if (isMeadow(px, pz)) sprouts.push([px, pz, height, yellow])
    }
  }
  const flowers = new THREE.InstancedMesh(flowerGeometry, flowerMat, sprouts.length)
  flowers.name = 'Meadow wildflowers'
  flowers.receiveShadow = true
  sprouts.forEach(([x, z, h, yellow], i) => {
    pose.position.set(x, 0, z)
    pose.rotation.y = random() * TAU
    pose.scale.set(0.40, h + 0.055 + random() * 0.09, 0.40)
    pose.updateMatrix()
    flowers.setMatrixAt(i, pose.matrix)
    flowers.setColorAt(i, tint.setHex(yellow ? 0xf3cb76 : 0xffffff))
  })
  scene.add(flowers)
}

export function paintWaterline(material, waterLevel, meadow = false) {
  material.customProgramCacheKey = () => meadow ? 'meadow-waterline' : 'waterline'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.waterLevel = waterLevel
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 coastPoint;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        coastPoint = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 coastPoint;
        uniform float waterLevel;
        ${meadow ? MEADOW_PATCH : ''}
      `)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${meadow ? `
          if (coastPoint.y > -0.15) {
            float variation = turfLight(meadowPatch(coastPoint.xz));
            diffuseColor.rgb *= mix(variation, 1.0, smoothstep(0.0, 0.15, -coastPoint.y));
          }
        ` : ''}
      `)
      .replace('#include <envmap_fragment>', `#include <envmap_fragment>
        float lineDistance = abs(coastPoint.y - waterLevel);
        float pixel = max(fwidth(coastPoint.y), 0.001);
        float stripe = 1.0 - smoothstep(max(0.0, 0.028 - pixel * 0.5), 0.028 + pixel * 0.5, lineDistance);
        outgoingLight = mix(outgoingLight, vec3(0.92, 0.98, 0.91), stripe * min(0.91, 0.056 / pixel));
      `)
  }
}

// 2D gradient (Perlin) noise. Stretching the sample grid elongates the wave crests.
const SEA_NOISE = `${NOISE_HASH}
  float seaNoise(vec2 point) {
    vec2 cell = floor(point), f = fract(point);
    vec2 blend = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    vec2 x = vec2(1.0, 0.0), y = vec2(0.0, 1.0);
    float a = dot(sceneryHash(cell) * 2.0 - 1.0, f);
    float b = dot(sceneryHash(cell + x) * 2.0 - 1.0, f - x);
    float c = dot(sceneryHash(cell + y) * 2.0 - 1.0, f - y);
    float d = dot(sceneryHash(cell + 1.0) * 2.0 - 1.0, f - 1.0);
    return mix(mix(a, b, blend.x), mix(c, d, blend.x), blend.y) * 1.6;
  }
`

function paintSea(THREE, sea, clock, waterLevel) {
  const shoreOffset = SHORE_HARMONICS.map(([frequency, phase, amplitude]) =>
    `sin(angle * ${frequency.toFixed(1)} + (${phase})) * ${amplitude}`).join(' + ')
  sea.material.onBeforeCompile = (shader) => {
    shader.uniforms.ambientTime = clock
    shader.uniforms.waterLevel = waterLevel
    shader.uniforms.shallowWater = { value: new THREE.Color(0x66c6b6) }
    shader.uniforms.shelfWater = { value: new THREE.Color(0x4cb5af) }
    shader.uniforms.waveColor = { value: new THREE.Color(0xc7e9de) }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 seaPoint;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        seaPoint = (modelMatrix * vec4(transformed, 1.0)).xz;
      `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 seaPoint;
        uniform float ambientTime;
        uniform float waterLevel;
        uniform vec3 shallowWater;
        uniform vec3 shelfWater;
        uniform vec3 waveColor;
        ${SEA_NOISE}
      `)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float swell = waterLevel - (${SEA_Y});
        float radius = length(seaPoint);
        float mainland = radius - ${ISLAND.sand.toFixed(1)};
        if (mainland < 8.2 && mainland > -1.1) {
          float angle = atan(seaPoint.x, seaPoint.y);
          mainland -= (${shoreOffset}) - swell / ${SHORE_SLOPE};
        }
        // Match the tapered islet's radius at the current water level.
        float isletRadius = ${(SIZES.islet.radius + 0.5).toFixed(1)} - (0.2 + swell) * (0.5 / 1.2);
        float islet = length(seaPoint - vec2(${ZONES.islet.x.toFixed(1)}, ${ZONES.islet.z.toFixed(1)})) - isletRadius;
        float shoreDistance = max(0.0, min(mainland, islet));
        vec3 shoal = mix(shallowWater, shelfWater, smoothstep(0.0, 3.4, shoreDistance));
        diffuseColor.rgb = mix(shoal, diffuseColor.rgb, smoothstep(0.55, 6.4, shoreDistance));
        // The sand meshes extend beyond the point where the water becomes opaque.
        diffuseColor.a = mix(0.49, 1.0, smoothstep(0.06, 3.8, shoreDistance));

        float shoreFoam = 0.0;
        if (shoreDistance < 7.2) {
          vec2 drift = ambientTime * vec2(0.054, -0.033);
          vec2 wavespace = vec2(seaPoint.x + 0.38 * seaPoint.y, seaPoint.y - 0.28 * seaPoint.x);
          float wave = seaNoise(wavespace * vec2(0.47, 0.86) + drift);
          float grain = seaNoise(seaPoint * 2.05 - drift * 1.45);
          float fade = 1.0 - smoothstep(1.7, 7.2, shoreDistance);
          float crest = 0.39 + 0.047 * sin(ambientTime * 0.69 + seaPoint.x * 0.18);
          float line = 1.0 - smoothstep(0.012, 0.052, abs(wave - crest));
          float brokenCrest = line * smoothstep(-0.18, 0.29, grain);
          float speck = smoothstep(0.55, 0.74, grain) * smoothstep(-0.33, 0.32, wave);
          diffuseColor.rgb = mix(diffuseColor.rgb, waveColor, fade * (brokenCrest * 0.31 + speck * 0.33));

          float reach = max(0.10, 0.26 + 0.25 * wave + 0.12 * grain);
          float feather = 1.0 - smoothstep(reach * 0.32, reach, shoreDistance);
          shoreFoam = feather * mix(0.29, 0.83, smoothstep(-0.56, 0.52, wave + grain * 0.65));
          diffuseColor.a = mix(diffuseColor.a, 1.0, shoreFoam * 0.86);
        }
      `)
      .replace('#include <envmap_fragment>', `#include <envmap_fragment>
        outgoingLight = mix(outgoingLight, vec3(0.92, 0.98, 0.91), shoreFoam);
      `)
  }
}

function makeFlock(THREE, scene, name, count, wingGeometry, bodyGeometry, bodyColor) {
  const wingMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true })
  const bodyMat = new THREE.MeshLambertMaterial({ color: bodyColor })
  const wings = new THREE.InstancedMesh(wingGeometry, wingMat, count * 2)
  const bodies = new THREE.InstancedMesh(bodyGeometry, bodyMat, count)
  wings.name = `${name} wings`
  bodies.name = `${name} bodies`
  for (const mesh of [wings, bodies]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.frustumCulled = false
    scene.add(mesh)
  }
  const body = new THREE.Object3D(), wing = new THREE.Object3D()
  const matrix = new THREE.Matrix4()
  return {
    place(i, x, y, z, yaw, bank, flap) {
      body.position.set(x, y, z)
      body.rotation.set(0, yaw, bank, 'YXZ')
      body.updateMatrix()
      bodies.setMatrixAt(i, body.matrix)
      for (let k = 0; k < 2; k++) {
        const side = 1 - 2 * k
        wing.rotation.set(0, 0, side * flap + k * Math.PI)
        wing.updateMatrix()
        wings.setMatrixAt(i * 2 + k, matrix.multiplyMatrices(body.matrix, wing.matrix))
      }
    },
    flush() {
      wings.instanceMatrix.needsUpdate = true
      bodies.instanceMatrix.needsUpdate = true
    },
  }
}

export function createAmbient(THREE, scene, { trees, sea, turf, waterLevel }) {
  const clock = { value: 0 }
  plantMeadow(THREE, scene, clock, meadowMask(), turf)
  paintSea(THREE, sea, clock, waterLevel)

  const colors = (hexes) => hexes.map((hex) => new THREE.Color(hex))
  const butterflyWing = paintedGeometry(THREE,
    [[0, 0, 0.09], [0.20, 0, 0.18], [0.27, 0, 0.09], [0.17, 0, -0.06], [0.16, 0, -0.16], [0, 0, -0.09], [0.125, 0, 0.035]],
    [[0, 1, 6], [1, 2, 6], [2, 3, 6], [3, 4, 6], [4, 5, 6], [5, 0, 6]],
    colors([0xe69c58, 0xd48244, 0xa75d44, 0xe9a451, 0xb1744d, 0xe1a05f, 0xffe2a0]))
  const butterflyBody = new THREE.IcosahedronGeometry(1, 0).scale(0.025, 0.028, 0.12)
  const butterflySites = [[-10.7, -2.2, 1.7], [10.3, 10.0, 1.45], [1.5, -4.7, 1.4]]
  const butterflies = makeFlock(THREE, scene, 'Butterfly', butterflySites.length, butterflyWing, butterflyBody, 0x604735)

  const gullWing = paintedGeometry(THREE,
    [[0, 0, 0.11], [0.28, 0, 0.16], [0.49, 0, 0.07], [0.73, 0, -0.085], [0.48, 0, -0.12], [0.25, 0, -0.085], [0, 0, -0.11]],
    [[0, 1, 5], [0, 5, 6], [1, 2, 4], [1, 4, 5], [2, 3, 4]],
    colors([0xf5f2e6, 0xfcfbf2, 0xd5d8d3, 0x4f5d60, 0x697276, 0xf4f4e9, 0xe9ece6]))
  const gullBody = new THREE.IcosahedronGeometry(1, 0).scale(0.083, 0.076, 0.27)
  const gulls = makeFlock(THREE, scene, 'Gull', 3, gullWing, gullBody, 0xf4f2e7)

  function poseWildlife(t) {
    butterflySites.forEach(([cx, cz, r], i) => {
      const a = i * 2.4 + t * (0.88 + i * 0.13)
      const x = cx + r * Math.cos(a), z = cz + r * 0.68 * Math.sin(a * 1.13)
      const yaw = Math.atan2(-Math.sin(a), 0.77 * Math.cos(a * 1.13))
      butterflies.place(i, x, 0.97 + 0.22 * Math.sin(a * 2.18), z, yaw, 0.18 * Math.cos(a), 0.34 + 0.68 * Math.sin(t * 19 + i))
    })
    butterflies.flush()
    for (let i = 0; i < 3; i++) {
      const a = i * TAU / 3 + 0.66 + t * (0.15 + i * 0.014)
      const radius = 24.5 + i * 2.7
      const flap = Math.max(0, Math.sin(t * 0.8 + i) - 0.52) * Math.sin(t * 8 + i) * 0.65
      gulls.place(i, radius * Math.cos(a), 4.6 + i * 0.66 + 0.43 * Math.sin(a * 2), radius * Math.sin(a),
        -a, 0.25, 0.12 + flap)
    }
    gulls.flush()
  }

  poseWildlife(0)
  return function update(dt, _t, reduced) {
    // Keep the current pose if the preference changes, so the scenery never jumps.
    if (reduced) return
    clock.value += dt
    const t = clock.value
    waterLevel.value = SEA_Y + 0.038 * Math.sin(t * 0.72)
    sea.position.y = waterLevel.value
    poseWildlife(t)
    trees.forEach((tree, i) => {
      tree.rotation.x = Math.sin(t * 0.92 + i * 0.70) * 0.014
      tree.rotation.z = Math.cos(t * 1.12 + i * 0.58) * 0.020
    })
  }
}
