/**
 * Puppy Workbench — dogs (= the AI) and the whale (= the model), placeholder bodies.
 *
 * Every dog is a little rig of pivots (body, head, legs, tail) driven by named
 * poses. A pose only sets targets; the values ease towards them every frame, so
 * nothing snaps (the "nothing pops" rule). Breed sets proportions, colours and
 * how the generic poses look (spec §6). The art pass swaps the meshes, not the rig API.
 */
import { SIZES, SEA_Y, ZONES } from './layout.js'

export const BREEDS = {
  greyhound: { shoulder: SIZES.dog.shoulder, length: SIZES.dog.length, leg: 0.62, coat: 0xd9b48a, belly: 0xf6eee2, ears: 'fold', tail: 'whip', neck: 0.28, snout: 1.5 },
  shiba: { shoulder: 0.66, length: 1.0, leg: 0.46, coat: 0x3b302a, belly: 0xe8d2b0, ears: 'up', tail: 'curl', neck: 0.12, snout: 1.0 },
  corgi: { shoulder: 0.5, length: 1.1, leg: 0.28, coat: 0xd98a4a, belly: 0xfbf7f0, ears: 'big', tail: 'stub', neck: 0.08, snout: 1.0 },
  beagle: { shoulder: 0.66, length: 1.0, leg: 0.46, coat: 0x9a6a40, belly: 0xfbf7f0, ears: 'flop', tail: 'up', neck: 0.1, snout: 1.2 },
  pom: { shoulder: 0.45, length: 0.62, leg: 0.3, coat: 0xf3ece0, belly: 0xffffff, ears: 'up', tail: 'plume', neck: 0.02, snout: 0.6, fluff: true },
}
export const HELPER_BREEDS = ['shiba', 'corgi', 'beagle', 'pom']
const COLLARS = [0x5b8def, 0x3fae7a, 0xe0a23b, 0x9b6bd8, 0xe0607e]
// Torus cross-section around the exported neck bone, measured from its base.
const COLLAR_FIT = {
  shiba: { offset: 0.079, radius: 0.121, depth: 0.107 },
  corgi: { offset: 0.074, radius: 0.123, depth: 0.107 },
  beagle: { offset: 0.083, radius: 0.101, depth: 0.100 },
  pom: { offset: 0.078, radius: 0.126, depth: 0.113 },
}
const SWEATER = 0xf08a7e
const DARK = 0x2a2523

// target values per pose; anything missing falls back to `idle`
const POSES = {
  idle: { sit: 0, lie: 0, head: 0.05, headYaw: 0, tail: 0.2, wag: 0.25, gait: 0, lift: 0, tremble: 0, crouch: 0 },
  walk: { gait: 1, head: 0.05, wag: 0.4, tail: 0.3 },
  trot: { gait: 1.25, head: 0.15, wag: 0.5, tail: 0.25 },
  sprint: { gait: 2.4, head: -0.15, wag: 0.1, tail: -0.1, crouch: 0.25 },
  sniff: { head: -0.7, lift: 1, wag: 0.6, tail: 0.4 },
  dig: { head: -0.6, lift: 0, gait: 0, dig: 1, wag: 0.5, tail: 0.5 },
  lookUp: { sit: 1, head: 0.75, wag: 0.3, tail: 0.1 },
  sad: { head: -0.45, tail: -1.1, wag: 0, tremble: 1, crouch: 0.3 },
  beg: { sit: 1, head: 0.35, lift: 1, wag: 0.5, tail: 0.1 },
  happy: { head: 0.3, wag: 1, tail: 0.6, hop: 1 },
  sleep: { lie: 1, head: -0.35, wag: 0, tail: -0.3 },
}

const TURN = Math.PI * 2
// Tracks are pairs of normalized time and offset. They start at zero and ease between keys.
const HOP_TRACKS = {
  lift: [0.2, 0, 0.34, 0.13, 0.5, 0.25, 0.68, 0.13, 0.79, 0, 1, 0],
  squash: [0.2, -0.15, 0.34, 0.12, 0.58, 0.04, 0.76, 0.04, 0.84, -0.12, 1, 0],
}
const GESTURE_MOTIONS = {
  headTilt: { duration: 1.05, tracks: { headRoll: [0.22, 0.45, 0.68, 0.45, 1, 0] } },
  hop: { duration: 0.73, tracks: HOP_TRACKS },
  doubleHop: { duration: 1.1, sample(p, frame) {
    const hop = (p * 2) % 1
    frame.lift = trackValue(HOP_TRACKS.lift, hop) * 0.65
    frame.squash = trackValue(HOP_TRACKS.squash, hop) * 0.75
  } },
  spin: { duration: 0.78, tracks: {
    yaw: [0.17, 0, 0.86, TURN, 1, TURN], lift: [0.15, 0, 0.48, 0.14, 0.86, 0, 1, 0],
    squash: [0.16, -0.09, 0.45, 0.07, 0.87, -0.06, 1, 0],
  } },
  tailChase: { duration: 1.05, tracks: {
    yaw: [0.12, 0, 0.93, TURN * 2, 1, TURN * 2], roll: [0.2, -0.16, 0.8, -0.16, 1, 0],
    headYaw: [0.18, 0.26, 0.83, 0.26, 1, 0], wag: [0.15, 1, 0.88, 1, 1, 0],
  } },
  shake: { duration: 0.74, sample(p, frame) {
    const shake = Math.sin(p * 7 * TURN) * Math.min(1, p * 12) * (1 - p) ** 2
    frame.roll = shake * 0.22
    frame.headRoll = shake * 0.13
    frame.earRoll = shake * 0.37
  } },
  bow: { duration: 1.12, tracks: {
    pitch: [0.23, 0.23, 0.7, 0.23, 1, 0], hindPivot: [0.23, 1, 0.7, 1, 1, 0],
    lift: [0.23, 0.065, 0.7, 0.065, 1, 0], headPitch: [0.23, -0.16, 0.7, -0.16, 1, 0],
    wag: [0.22, 1, 0.74, 1, 1, 0], squash: [0.23, -0.07, 0.7, -0.07, 1, 0],
  } },
  wiggle: { duration: 0.67, sample(p, frame) {
    frame.yaw = Math.sin(p * 4 * TURN) * Math.sin(p * Math.PI) * 0.16
    frame.roll = -frame.yaw * 0.4
    frame.headYaw = -frame.yaw * 0.45
  } },
  stretch: { duration: 1.45, tracks: {
    pitch: [0.43, 0.12, 0.67, 0.12, 1, 0], lengthen: [0.43, 0.08, 0.67, 0.08, 1, 0],
    headPitch: [0.43, -0.13, 0.67, -0.13, 1, 0],
  } },
  sneeze: { duration: 0.61, tracks: {
    headPitch: [0.42, -0.22, 0.55, 0.36, 0.7, 0.12, 1, 0],
    jaw: [0.4, 0, 0.53, 0.27, 0.7, 0, 1, 0],
    pitch: [0.41, -0.025, 0.54, 0.08, 1, 0], squash: [0.4, 0, 0.55, -0.08, 1, 0],
  } },
  yawn: { duration: 1.55, tracks: {
    jaw: [0.46, 0.42, 0.62, 0.42, 1, 0], blink: [0.39, 0.9, 0.68, 0.9, 1, 0],
  } },
  nod: { duration: 0.66, tracks: {
    headPitch: [0.12, -0.08, 0.29, 0.26, 0.48, -0.08, 0.67, 0.24, 1, 0],
  } },
  perk: { duration: 0.46, tracks: {
    earPitch: [0.23, 0.3, 0.59, 0.22, 1, 0], earSpread: [0.23, -0.15, 0.59, -0.12, 1, 0],
    headPitch: [0.24, -0.15, 0.54, -0.12, 1, 0],
  } },
  droop: { duration: 1.25, tracks: {
    earPitch: [0.41, -0.23, 0.72, -0.23, 1, 0], earSpread: [0.41, 0.23, 0.72, 0.23, 1, 0],
    headPitch: [0.42, 0.23, 0.72, 0.23, 1, 0],
  } },
  pounce: { duration: 0.93, tracks: {
    squash: [0.27, -0.15, 0.46, 0.1, 0.68, -0.12, 1, 0], pitch: [0.27, -0.13, 0.54, 0.09, 1, 0],
    lift: [0.29, 0, 0.48, 0.16, 0.66, 0, 1, 0], forward: [0.29, 0, 0.65, 0.4, 0.73, 0.4, 1, 0],
  } },
  roll: { duration: 1.52, tracks: {
    roll: [0.4, 1.4, 0.65, 1.4, 1, 0], squash: [0.12, -0.08, 0.45, 0, 0.72, 0, 0.9, -0.06, 1, 0],
  } },
  scratch: { duration: 0.94, sample(p, frame) {
    const jitter = Math.sin(p * 7 * TURN) * Math.sin(p * Math.PI)
    frame.headRoll = -0.18 * Math.sin(p * Math.PI) + 0.11 * jitter
    frame.roll = 0.035 * jitter
    frame.paw = -0.35 * Math.sin(p * Math.PI) + 0.25 * jitter
  } },
}
export const GESTURES = Object.freeze(Object.keys(GESTURE_MOTIONS))

const REST_GESTURE = {
  lift: 0, forward: 0, pitch: 0, yaw: 0, roll: 0, hindPivot: 0, squash: 0, lengthen: 0,
  headPitch: 0, headYaw: 0, headRoll: 0, earPitch: 0, earSpread: 0, earRoll: 0, jaw: 0, blink: 0, wag: 0, paw: 0,
}
const smooth = (p) => p * p * (3 - 2 * p)

function trackValue(keys, p) {
  let time = 0, value = 0
  for (let i = 0; i < keys.length; i += 2) {
    const end = keys[i], next = keys[i + 1]
    if (p <= end) return value + (next - value) * smooth((p - time) / (end - time))
    time = end
    value = next
  }
  return value
}

function dogMotion(THREE, fx, rig, { head, neck, tail = [], ears = [], eyes = [], forelegs = [], jaw, hindPaw, shoulder, length, anchorHeight }) {
  const emoteAnchor = new THREE.Object3D()
  if (head) {
    emoteAnchor.position.copy(head.getWorldPosition(new THREE.Vector3()))
    emoteAnchor.position.y += anchorHeight
    head.worldToLocal(emoteAnchor.position)
    head.add(emoteAnchor)
  } else {
    emoteAnchor.position.set(0, shoulder * 1.2, length * 0.3)
    rig.add(emoteAnchor)
  }

  const restores = []
  const angles = new THREE.Euler(0, 0, 0, 'YXZ')
  const offset = new THREE.Quaternion()
  const rotate = (node) => {
    if (!node) return () => {}
    const bind = node.getWorldQuaternion(new THREE.Quaternion())
    const inverseBind = bind.clone().invert()
    const base = new THREE.Quaternion()
    let applied = false
    restores.push(() => {
      if (applied) node.quaternion.copy(base)
      applied = false
    })
    return (pitch, yaw, roll) => {
      if (!(pitch || yaw || roll)) return
      base.copy(node.quaternion)
      // Express dog-space axes in the bone's bind orientation, then add to the animated pose.
      offset.setFromEuler(angles.set(pitch, yaw, roll)).premultiply(inverseBind).multiply(bind)
      node.quaternion.multiply(offset)
      applied = true
    }
  }
  const rotateHead = rotate(head)
  const rotateNeck = rotate(neck)
  const rotateTail = tail.map(rotate)
  const rotateEars = ears.map(rotate)
  const foldForelegs = forelegs.map(rotate)
  const rotateJaw = rotate(jaw)
  const rotatePaw = rotate(hindPaw)
  const closeEyes = eyes.map((eye) => {
    let baseY
    restores.push(() => {
      if (baseY !== undefined) eye.scale.y = baseY
      baseY = undefined
    })
    return (amount) => {
      if (!amount) return
      baseY = eye.scale.y
      eye.scale.y *= 1 - amount
    }
  })

  const frame = { ...REST_GESTURE }
  const channels = Object.keys(frame)
  let active
  let wagLeft = 0, wagAmount = 0, age = 0
  const headForward = new THREE.Vector3(0, 0, 1)
  const orientation = new THREE.Quaternion()
  if (head) headForward.applyQuaternion(head.getWorldQuaternion(orientation).invert())
  const lookPoint = new THREE.Vector3()
  const direction = new THREE.Vector3()
  const headPosition = new THREE.Vector3()
  const forward = new THREE.Vector3()
  let looking = false, lookYaw = 0, lookPitch = 0
  const updateLook = (dt, reduced) => {
    let yaw = 0, pitch = 0
    if (looking && head) {
      rig.worldToLocal(direction.copy(lookPoint)).sub(rig.worldToLocal(head.getWorldPosition(headPosition)))
      if (direction.lengthSq() > 1e-10) {
        forward.copy(headForward).applyQuaternion(head.getWorldQuaternion(orientation))
        forward.applyQuaternion(rig.getWorldQuaternion(orientation).invert())
        const yawDelta = Math.atan2(direction.x, direction.z) - Math.atan2(forward.x, forward.z)
        const pitchOf = (v) => Math.atan2(-v.y, Math.hypot(v.x, v.z))
        yaw = THREE.MathUtils.clamp(Math.atan2(Math.sin(yawDelta), Math.cos(yawDelta)), -0.8, 0.8)
        pitch = THREE.MathUtils.clamp(pitchOf(direction) - pitchOf(forward), -0.35, 0.35)
      }
    }
    const ease = reduced ? 1 : 1 - Math.exp(-dt * 6)
    lookYaw += (yaw - lookYaw) * ease
    lookPitch += (pitch - lookPitch) * ease
    if (!looking && Math.abs(lookYaw) < 1e-4) lookYaw = 0
    if (!looking && Math.abs(lookPitch) < 1e-4) lookPitch = 0
  }

  const nextBlink = () => 2.5 + Math.random() * 3.5
  const nextTwitch = () => 4 + Math.random() * 6
  let blinkIn = nextBlink(), doubleBlink = Math.random() < 0.22
  let twitchIn = nextTwitch(), twitchEar = Math.floor(Math.random() * ears.length)
  const blinkShape = [0.25, 0.9, 0.65, 0.9, 1, 0]
  const phase = Math.random() * TURN
  // Sleeping curl: the torso is one rigid bone, so the dog reads as curled up by
  // turning neck and head back along one flank and wrapping the tail round to
  // the same side. Each dog has its own side and depth; it eases in and out.
  const curlSide = Math.random() < 0.5 ? -1 : 1
  const curlDepth = 0.8 + Math.random() * 0.35
  let curl = 0

  return {
    api: {
      fx, emoteAnchor,
      gesture(name, { speed = 1 } = {}) {
        if (!Object.hasOwn(GESTURE_MOTIONS, name)) return Promise.resolve()
        const motion = GESTURE_MOTIONS[name]
        const duration = motion.duration / (Number.isFinite(speed) && speed > 0 ? speed : 1)
        const from = active && { ...frame, yaw: Math.atan2(Math.sin(frame.yaw), Math.cos(frame.yaw)) }
        active?.resolve()
        return new Promise((resolve) => {
          active = { name, motion, duration, from, elapsed: 0, side: Math.random() < 0.5 ? -1 : 1, resolve }
        })
      },
      lookAt(point) {
        looking = point != null
        if (looking) lookPoint.copy(point)
      },
      wagBoost(seconds) {
        if (Number.isFinite(seconds)) wagLeft = Math.max(wagLeft, seconds)
      },
    },
    restore() {
      for (const restore of restores) restore()
    },
    update(dt, reduced, pose) {
      age += dt
      Object.assign(frame, REST_GESTURE)
      if (active) {
        active.elapsed += dt
        const { name, motion, duration, elapsed, from, side, resolve } = active
        if (reduced || elapsed >= duration) {
          active = undefined
          resolve()
        } else {
          const p = elapsed / duration
          if (motion.tracks) {
            for (const channel in motion.tracks) frame[channel] = trackValue(motion.tracks[channel], p)
          }
          motion.sample?.(p, frame)
          if (name === 'headTilt') frame.headRoll *= side
          if (name === 'roll') {
            frame.roll *= side
            frame.lift = Math.min(0.17, shoulder * 0.3) * Math.sin(Math.abs(frame.roll))
          }
          if (name === 'yawn' && !jaw) {
            frame.headPitch = -frame.jaw * 0.65
            frame.squash = frame.jaw * 0.1
          }
          if (from) {
            const blend = smooth(Math.min(1, elapsed / Math.min(0.14, duration * 0.5)))
            for (const channel of channels) frame[channel] = from[channel] * (1 - blend) + frame[channel] * blend
          }
        }
      }

      const pivot = -length * 0.32 * frame.hindPivot
      fx.position.set(0, frame.lift + pivot * Math.sin(frame.pitch), frame.forward + pivot * (1 - Math.cos(frame.pitch)))
      fx.rotation.set(frame.pitch, frame.yaw, frame.roll, 'YXZ')
      const height = 1 + frame.squash, stretch = 1 + frame.lengthen
      const width = 1 / Math.sqrt(height)
      fx.scale.set(width / stretch, height, width * stretch)

      const asleep = pose === 'sleep'
      const ambient = !reduced && !asleep
      curl += ((asleep ? curlDepth : 0) - curl) * (reduced ? 1 : 1 - Math.exp(-dt * 2.5))
      if (!asleep && curl < 1e-3) curl = 0
      // Keep the continuous breathing pulse below the finite gesture transform.
      // Asleep: slower, deeper breaths.
      rig.scale.y = reduced ? 1
        : asleep ? 1 + 0.03 * Math.sin(age * TURN * 0.22 + phase)
          : 1 + 0.012 * Math.sin(age * TURN * 0.35 + phase)
      let blink = asleep ? 0.9 : frame.blink
      let twitch = 0
      if (ambient && eyes.length) {
        blinkIn -= dt
        if (blinkIn <= 0) {
          const elapsed = -blinkIn
          const blinkAge = elapsed < 0.12 ? elapsed : elapsed - 0.19
          if (blinkAge >= 0 && blinkAge < 0.12 && (elapsed < 0.12 || doubleBlink)) {
            blink = Math.max(blink, trackValue(blinkShape, blinkAge / 0.12))
          }
          if (elapsed >= (doubleBlink ? 0.31 : 0.12)) {
            blinkIn = nextBlink()
            doubleBlink = Math.random() < 0.22
          }
        }
      }
      if (ambient && ears.length) {
        twitchIn -= dt
        if (twitchIn <= -0.24) {
          twitchIn = nextTwitch()
          twitchEar = Math.floor(Math.random() * ears.length)
        }
        if (twitchIn < 0) {
          const p = -twitchIn / 0.24
          twitch = 0.28 * Math.sin(p * TURN) * Math.sin(p * Math.PI)
        }
      }

      wagLeft = Math.max(0, wagLeft - dt)
      wagAmount = reduced ? 0 : Math.min(1, wagLeft / 0.12, wagAmount + dt / 0.1)
      const wag = Math.sin(age * TURN * 5 + phase) * Math.max(wagAmount, frame.wag)
      const tailCurl = -curlSide * curl * 1.1
      rotateTail.forEach((apply, i) => apply(0, wag * 0.42 / (i + 1) + (i ? 0 : tailCurl), wag * 0.12))
      updateLook(dt, reduced)
      const neckShare = neck ? 0.22 : 0
      const curlYaw = curlSide * curl
      rotateNeck(lookPitch * neckShare, lookYaw * neckShare + curlYaw * (neck ? 0.75 : 0), 0)
      rotateHead(frame.headPitch + lookPitch * (1 - neckShare), frame.headYaw + lookYaw * (1 - neckShare) + curlYaw * (neck ? 0.55 : 1),
        frame.headRoll + curlSide * curl * 0.35)
      rotateEars.forEach((apply, i) => {
        const spread = frame.earSpread + (i === twitchEar ? twitch : 0)
        apply(frame.earPitch, 0, frame.earRoll + (i === 0 ? 1 : -1) * spread)
      })
      rotateJaw(frame.jaw, 0, 0)
      foldForelegs.forEach((apply) => apply(frame.hindPivot * 0.7, 0, 0))
      rotatePaw(frame.paw, 0, 0)
      closeEyes.forEach((apply) => apply(blink))
    },
  }
}

export function makeDog(THREE, breedName, { lead = false, collar = -1 } = {}) {
  const B = BREEDS[breedName] ?? BREEDS.shiba
  const mats = new Map()
  const mat = (color) => {
    if (!mats.has(color)) mats.set(color, new THREE.MeshLambertMaterial({ color, flatShading: true }))
    return mats.get(color)
  }
  const add = (parent, geo, color, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat(color))
    m.position.set(x, y, z)
    m.castShadow = true
    parent.add(m)
    return m
  }
  const legLen = B.shoulder * B.leg
  const r = (B.shoulder - legLen) / 2
  const half = B.length * 0.32

  const root = new THREE.Group()          // on the ground, heading = rotation.y (forward = +z)
  const fx = new THREE.Group()
  const rig = new THREE.Group()
  root.add(fx)
  fx.add(rig)
  const hips = new THREE.Group()          // body pivot at the hips, so sitting tilts it up
  hips.position.set(0, legLen + r, -half)
  rig.add(hips)
  const body = new THREE.Group()
  body.position.z = half
  hips.add(body)
  const torso = add(body, new THREE.CapsuleGeometry(r, half * 2, 3, 8), B.coat)
  torso.rotation.x = Math.PI / 2
  if (B.fluff) torso.scale.set(1.35, 1.35, 1.1)
  const belly = add(body, new THREE.SphereGeometry(r * 0.85, 8, 6), B.belly, 0, -r * 0.35, half * 0.6)
  belly.scale.set(0.9, 0.7, 1.4)
  if (lead) {
    const sweater = add(body, new THREE.CapsuleGeometry(r * 1.12, half * 1.1, 3, 8), SWEATER, 0, 0, half * 0.35)
    sweater.rotation.x = Math.PI / 2
  }

  // legs: pivots at the shoulders/hips, mesh hangs down
  const legs = []
  for (const [x, z, front] of [[-r * 0.6, half * 2, true], [r * 0.6, half * 2, true], [-r * 0.6, 0, false], [r * 0.6, 0, false]]) {
    const pivot = new THREE.Group()
    pivot.position.set(x, legLen + r * 0.3, z - half)
    rig.add(pivot)
    const leg = add(pivot, new THREE.CylinderGeometry(r * 0.28, r * 0.22, legLen + r * 0.3, 6), B.coat, 0, -(legLen + r * 0.3) / 2, 0)
    add(leg, new THREE.SphereGeometry(r * 0.3, 6, 4), B.belly, 0, -(legLen + r * 0.3) / 2, r * 0.1)
    legs.push({ pivot, front, side: x < 0 ? -1 : 1 })
  }

  // neck + head
  const neck = new THREE.Group()
  neck.position.set(0, r * 0.5, half * 2 + r * 0.2)
  body.add(neck)
  add(neck, new THREE.CylinderGeometry(r * 0.45, r * 0.6, B.neck + r * 0.6, 6), B.coat, 0, (B.neck + r * 0.6) / 2, 0).rotation.x = 0.35
  const head = new THREE.Group()
  head.position.set(0, B.neck + r * 0.8, r * 0.3)
  neck.add(head)
  const skull = add(head, new THREE.SphereGeometry(r * 1.05, 8, 6), B.coat)
  if (B.fluff) skull.scale.setScalar(1.15)
  const snout = add(head, new THREE.CylinderGeometry(r * 0.32, r * 0.5, r * 0.9 * B.snout, 6), B.belly, 0, -r * 0.15, r * (0.7 + 0.35 * B.snout))
  snout.rotation.x = Math.PI / 2
  add(head, new THREE.SphereGeometry(r * 0.16, 6, 4), DARK, 0, -r * 0.1, r * (1.15 + 0.7 * B.snout))
  const eyes = [-1, 1].map((s) => add(head, new THREE.SphereGeometry(r * 0.17, 6, 4), DARK, s * r * 0.45, r * 0.25, r * 0.85))
  const ears = []
  for (const s of [-1, 1]) {
    let ear
    if (B.ears === 'flop') {
      ear = add(head, new THREE.SphereGeometry(r * 0.45, 6, 4), DARK, s * r * 0.95, -r * 0.2, 0)
      ear.scale.set(0.35, 1.4, 0.9)
    } else {
      const big = B.ears === 'big' ? 1.6 : B.ears === 'fold' ? 0.8 : 1
      ear = add(head, new THREE.ConeGeometry(r * 0.35 * big, r * 0.8 * big, 4), B.coat, s * r * 0.55, r * 0.95, -r * 0.1)
      ear.rotation.z = -s * 0.25
      if (B.ears === 'fold') { ear.rotation.x = -1.2; ear.position.z = -r * 0.5 }
    }
    ears.push(ear)
  }
  if (collar >= 0) {
    const ring = add(neck, new THREE.TorusGeometry(r * 0.62, r * 0.12, 6, 12), COLLARS[collar % COLLARS.length], 0, r * 0.2, 0)
    ring.rotation.x = Math.PI / 2 + 0.35
  }

  // tail
  const tail = new THREE.Group()
  tail.position.set(0, r * 0.3, -r * 0.6)
  hips.add(tail)
  if (B.tail === 'whip') add(tail, new THREE.CylinderGeometry(r * 0.08, r * 0.14, B.length * 0.55, 5), B.coat, 0, 0, -B.length * 0.27).rotation.x = Math.PI / 2
  else if (B.tail === 'curl') add(tail, new THREE.TorusGeometry(r * 0.5, r * 0.18, 5, 8, Math.PI * 1.4), B.coat, 0, r * 0.5, -r * 0.2).rotation.y = Math.PI / 2
  else if (B.tail === 'plume') add(tail, new THREE.SphereGeometry(r * 0.9, 7, 5), B.coat, 0, r * 0.8, r * 0.2)
  else if (B.tail === 'up') add(tail, new THREE.CylinderGeometry(r * 0.1, r * 0.16, r * 2.2, 5), B.coat, 0, r * 1.0, -r * 0.2).rotation.x = -0.4
  else add(tail, new THREE.SphereGeometry(r * 0.35, 6, 4), B.coat)

  const state = { ...POSES.idle, dig: 0, hop: 0 }
  let target = { ...POSES.idle, dig: 0, hop: 0 }
  let phase = Math.random() * 10
  let hopT = 0
  const motion = dogMotion(THREE, fx, rig, {
    head, tail: [tail], ears, eyes, forelegs: [legs[0].pivot, legs[1].pivot], hindPaw: legs[2].pivot,
    shoulder: B.shoulder, length: B.length, anchorHeight: r * 1.8,
  })

  const dog = {
    ...motion.api,
    breed: breedName, root, head, hips, lead,
    size: { shoulder: B.shoulder, length: B.length },
    pose: 'idle',
    /** Ease towards a pose. `happy` and the breed flavour of it are handled here. */
    play(name) {
      this.pose = name
      target = { ...POSES.idle, dig: 0, hop: 0, ...(POSES[name] ?? {}) }
      if (name === 'happy') hopT = 1
    },
    /** Head-only nudge, e.g. looking at the whale. */
    look(yaw) { target.headYaw = yaw },
    update(dt, t, reduced) {
      motion.restore()
      const k = reduced ? 1 : 1 - Math.exp(-dt * 8)
      for (const key of Object.keys(target)) state[key] += (target[key] - state[key]) * k
      phase += dt * (4 + state.gait * 5)
      const swing = Math.min(1, state.gait) * (breedName === 'greyhound' && this.pose === 'trot' ? 0.75 : 0.55)
      legs.forEach((leg, i) => {
        const opposite = (i === 0 || i === 3) ? 0 : Math.PI
        let a = Math.sin(phase + opposite) * swing
        if (leg.front && state.dig > 0.01) a = Math.sin(t * 16 + (leg.side > 0 ? Math.PI : 0)) * 0.6 * state.dig - 0.3 * state.dig
        if (leg.front && leg.side > 0) a -= state.lift * 1.1         // one paw raised (sniff, beg)
        if (!leg.front) a += state.sit * 1.3 + state.lie * 1.4        // hind legs fold
        if (leg.front) a -= state.lie * 1.3
        leg.pivot.rotation.x = a
      })
      const bob = Math.abs(Math.sin(phase)) * 0.04 * Math.min(1, state.gait)
      hips.rotation.x = -state.sit * 0.75 + state.crouch * 0.1
      hips.position.y = (legLen + r) * (1 - state.lie * 0.75 - state.crouch * 0.15) + bob
      if (hopT > 0) { hopT = Math.max(0, hopT - dt * 1.6); hips.position.y += Math.sin((1 - hopT) * Math.PI * 2) ** 2 * 0.25 }
      head.rotation.x = -state.head + state.sit * 0.55
      head.rotation.y = state.headYaw
      tail.rotation.x = -state.tail + Math.sin(t * 3) * 0.05
      tail.rotation.y = Math.sin(t * 14) * state.wag * 0.6
      root.position.x += state.tremble > 0.05 && !reduced ? Math.sin(t * 60) * 0.004 * state.tremble : 0
      motion.update(dt, reduced, this.pose)
    },
  }
  return dog
}

const DOG_CLIPS = {
  greyhound: { idle: 'idle', walk: 'trot', trot: 'trot', sprint: 'trot', sniff: 'idle', dig: 'idle', lookUp: 'sit_look_up', sad: 'tuck_tremble', beg: 'sit_look_up', happy: 'idle', sleep: 'tuck_tremble' },
  shiba: { idle: 'idle', walk: 'walk', trot: 'walk', sprint: 'walk', sniff: 'idle', dig: 'idle', lookUp: 'head_toss', sad: 'stubborn_sit', beg: 'stubborn_sit', happy: 'head_toss', sleep: 'sleep' },
  corgi: { idle: 'idle', walk: 'walk', trot: 'walk', sprint: 'walk', sniff: 'nudge', dig: 'nudge', lookUp: 'idle', sad: 'sploot', beg: 'idle', happy: 'sploot', sleep: 'sleep' },
  beagle: { idle: 'idle', walk: 'walk', trot: 'walk', sprint: 'walk', sniff: 'sniff_trail', dig: 'sniff_trail', lookUp: 'bay', sad: 'idle', beg: 'idle', happy: 'bay', sleep: 'sleep' },
  pom: { idle: 'idle', walk: 'walk', trot: 'walk', sprint: 'walk', sniff: 'idle', dig: 'idle', lookUp: 'idle', sad: 'idle', beg: 'idle', happy: 'bounce', sleep: 'sleep' },
}
const HELPER_SPEED = { trot: 1.35, sprint: 2.2 }
const GESTURE_SPEED = { head_toss: 1.3, nudge: 1.15, bay: 1.3, bounce: 2.55, spin: 1.9 }
const FADE_SECONDS = 0.25

function disposeDogMeshes(root) {
  root.traverse((obj) => {
    obj.geometry?.dispose()
    for (const material of [].concat(obj.material ?? [])) material.dispose()
  })
}

/** A Blender rig with the same pose API as makeDog. */
export function makeGltfDog(THREE, gltf, breed = 'greyhound', { lead = breed === 'greyhound', collar = -1 } = {}) {
  const { shoulder, length } = BREEDS[breed]
  const root = new THREE.Group()
  const fx = new THREE.Group()
  const tilt = new THREE.Group()
  root.add(fx)
  fx.add(tilt)
  const model = gltf.scene
  tilt.add(model)
  const legacy = breed === 'greyhound'
  model.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = o.receiveShadow = true
    for (const m of [].concat(o.material)) { m.flatShading = true; m.vertexColors = true; m.needsUpdate = true }
    if (!legacy && o.isSkinnedMesh) {
      o.frustumCulled = false
      o.geometry.addEventListener('dispose', () => o.skeleton.dispose())
    }
  })
  const neck = model.getObjectByName('neck')
  const fit = COLLAR_FIT[breed]
  if (collar >= 0 && neck && fit) {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(fit.radius, 0.013, 6, 16),
      new THREE.MeshLambertMaterial({ color: COLLARS[collar % COLLARS.length], flatShading: true }),
    )
    band.name = 'collar'
    band.position.y = fit.offset
    band.rotation.x = Math.PI / 2
    band.scale.y = fit.depth / fit.radius
    band.castShadow = band.receiveShadow = true
    neck.add(band)
  }
  const mixer = new THREE.AnimationMixer(model)
  const actions = {}
  for (const clip of gltf.animations ?? []) actions[clip.name] = mixer.clipAction(clip)
  const head = model.getObjectByName('head')
  const find = (...names) => names.map((name) => model.getObjectByName(name)).filter(Boolean)
  const motion = dogMotion(THREE, fx, tilt, {
    head, neck, shoulder, length, anchorHeight: Math.max(0.16, shoulder * 0.34),
    tail: find('tail', 'tail1', 'tail2'), ears: find('ear_L', 'ear_R'), eyes: find('eye_L', 'eye_R'),
    forelegs: legacy ? find('arm_L', 'arm_R') : find('fore_L', 'fore_R'),
    jaw: model.getObjectByName('jaw'), hindPaw: model.getObjectByName('hind_L_paw'),
  })
  const dispose = () => {
    mixer.stopAllAction()
    mixer.uncacheRoot(model)
    if (!legacy) disposeDogMeshes(model)
    model.removeFromParent()
  }
  const actor = { ...motion.api, breed, root, head: head ?? model, lead, size: { shoulder, length }, pose: 'idle', look() {}, dispose }
  if (!legacy) return animateHelper(THREE, actor, tilt, mixer, actions, motion)

  if (actions.sit_look_up) { actions.sit_look_up.setLoop(THREE.LoopOnce, 1); actions.sit_look_up.clampWhenFinished = true }
  const SPEED = { walk: 0.8, sprint: 1.9 }
  const TILT = { sniff: 0.22, dig: 0.3 }
  let current = null, hopT = 0, tiltTarget = 0
  const play = (name) => {
    const next = actions[DOG_CLIPS.greyhound[name]] ?? actions.idle
    if (!next) return
    next.timeScale = SPEED[name] ?? 1
    if (next !== current) {
      next.reset().fadeIn(FADE_SECONDS).play()
      current?.fadeOut(FADE_SECONDS)
      current = next
    }
  }
  play('idle')
  return {
    ...actor,
    play(name) {
      this.pose = name
      play(name)
      tiltTarget = TILT[name] ?? 0
      if (name === 'happy') hopT = 1
    },
    update(dt, t, reduced) {
      motion.restore()
      mixer.update(reduced ? dt * 4 : dt)
      tilt.rotation.x += (tiltTarget + (this.pose === 'dig' ? Math.sin(t * 14) * 0.05 : 0) - tilt.rotation.x) * Math.min(1, dt * 8)
      if (hopT > 0) { hopT = Math.max(0, hopT - dt * 1.6); tilt.position.y = Math.sin((1 - hopT) * Math.PI * 2) ** 2 * 0.25 } else tilt.position.y = 0
      motion.update(dt, reduced, this.pose)
    },
  }
}

function animateHelper(THREE, actor, tilt, mixer, actions, motion) {
  for (const clip of Object.keys(GESTURE_SPEED)) {
    if (!actions[clip]) continue
    actions[clip].setLoop(THREE.LoopOnce, 1)
    actions[clip].clampWhenFinished = true
  }
  const weights = new Map()
  let target, from, elapsed
  const grounded = new Set([actions.sleep, actions.sploot, actions.stubborn_sit].filter(Boolean))
  const paws = ['fore_L_paw', 'fore_R_paw', 'hind_L_paw', 'hind_R_paw']
    .map((name) => tilt.getObjectByName(name)).filter(Boolean)
  const pawPosition = new THREE.Vector3()
  const worldToRig = new THREE.Matrix4()
  const pawHeight = Math.min(...paws.map((paw) => paw.getWorldPosition(pawPosition).y))
  const groundBlend = () => {
    tilt.position.y = 0
    if (!paws.length || elapsed >= FADE_SECONDS || ![...weights.keys()].some((action) => grounded.has(action))) return
    // Quaternion blends can swing a folded leg below the paw line as the body lowers.
    tilt.updateWorldMatrix(true, true)
    worldToRig.copy(tilt.matrixWorld).invert()
    let lowest = pawHeight
    for (const paw of paws) {
      pawPosition.setFromMatrixPosition(paw.matrixWorld).applyMatrix4(worldToRig)
      lowest = Math.min(lowest, pawPosition.y)
    }
    tilt.position.y = pawHeight - lowest
  }
  const transition = (clip, speed = GESTURE_SPEED[clip] ?? 1) => {
    const next = actions[clip] ?? actions.idle
    if (!next) return
    next.setEffectiveTimeScale(speed)
    if (next === target) return
    if (!weights.has(next) || next.paused) {
      next.reset().setEffectiveWeight(weights.get(next) ?? (target ? 0 : 1)).play()
    }
    weights.set(next, next.getEffectiveWeight())
    from = new Map(weights)
    elapsed = target ? 0 : FADE_SECONDS
    target = next
  }
  transition('idle')
  const clips = DOG_CLIPS[actor.breed]
  return {
    ...actor,
    play(name) {
      this.pose = name
      transition(clips[name] ?? 'idle', HELPER_SPEED[name])
    },
    update(dt, t, reduced) {
      motion.restore()
      // Start from the current blend, including when a new pose interrupts a fade.
      if (elapsed < FADE_SECONDS) {
        elapsed = Math.min(FADE_SECONDS, elapsed + dt)
        const progress = elapsed / FADE_SECONDS
        for (const [action, start] of from) {
          const weight = start + ((action === target ? 1 : 0) - start) * progress
          if (weight === 0) {
            action.stop()
            weights.delete(action)
          } else {
            action.setEffectiveWeight(weight)
            weights.set(action, weight)
          }
        }
      }
      mixer.update(dt)
      groundBlend()
      if (target?.paused) {
        transition(target === actions.bounce && this.pose === 'happy' ? 'spin' : 'idle')
      }
      motion.update(dt, reduced, this.pose)
    },
  }
}

/** Keep the stage actor and its queued pose stable while GLTFLoader builds its skin. */
export function makeHelperDog(THREE, breed, load, collar, isActive) {
  const { shoulder, length } = BREEDS[breed]
  const root = new THREE.Group()
  const mount = new THREE.Group()
  const headAnchor = new THREE.Object3D()
  headAnchor.position.set(0, shoulder * 1.2, length * 0.3)
  root.add(mount, headAnchor)
  const emoteAnchor = new THREE.Object3D()
  headAnchor.add(emoteAnchor)
  let actor
  let reveal = 0
  const dog = {
    breed, root, emoteAnchor, lead: false, size: { shoulder, length }, pose: 'idle',
    get head() { return actor?.head ?? headAnchor },
    get fx() { return actor?.fx },
    play(name) { this.pose = name; actor?.play(name) },
    look(yaw) { actor?.look(yaw) },
    gesture(name, options) { return actor?.gesture(name, options) ?? Promise.resolve() },
    lookAt(point) { actor?.lookAt(point) },
    wagBoost(seconds) { actor?.wagBoost(seconds) },
    update(dt, t, reduced) {
      if (!actor) return
      reveal = Math.min(1, reveal + dt / FADE_SECONDS)
      mount.scale.setScalar(Math.max(0.001, reveal))
      actor.update(dt, t, reduced)
    },
  }
  const attach = (ready) => {
    if (!isActive()) {
      ready.dispose ? ready.dispose() : disposeDogMeshes(ready.root)
      return
    }
    actor = ready
    actor.play(dog.pose)
    mount.scale.setScalar(0.001)
    mount.add(actor.root)
    actor.emoteAnchor.add(emoteAnchor)
  }
  root.addEventListener('removed', () => {
    if (!actor) return
    if (actor.dispose) actor.dispose()
    else disposeDogMeshes(actor.root)
    actor = undefined
  })
  Promise.resolve().then(load).then((gltf) => {
    attach(makeGltfDog(THREE, gltf, breed, { collar }))
  }).catch((error) => {
    if (!isActive()) return
    console.warn(`[puppy-workflow] ${breed} model failed, placeholder used:`, error)
    attach(makeDog(THREE, breed, { collar }))
  })
  return dog
}

/** The whale out at sea: rises to think, sends advice as a glowing orb, sprays a rainbow. */
export function makeWhale(THREE, scene, tween, isAlive) {
  const W = SIZES.whale
  const mat = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true })
  const model = new THREE.Group()
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), mat(0x4f78a8))
  body.scale.set(2.2, 2.0, W.length / 2)
  body.castShadow = true
  model.add(body)
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), mat(0xdfe8ef))
  belly.scale.set(1.9, 1.4, W.length / 2 - 0.8)
  belly.position.set(0, -0.8, 0.6)
  model.add(belly)
  body.updateMatrixWorld(true)
  const ray = new THREE.Raycaster()
  const forward = W.length / 2 - 2.2
  for (const s of [-1, 1]) {
    ray.set(new THREE.Vector3(s * 4, 0.32, forward), new THREE.Vector3(-s, 0, 0))
    const hit = ray.intersectObject(body)[0]
    if (hit) {
      const normal = hit.face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(body.matrixWorld))
      const eye = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), mat(0x1d2230))
      eye.scale.set(0.15, 0.09, 0.065)
      eye.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)
      eye.position.copy(hit.point).addScaledVector(normal, -0.038)
      model.add(eye)
    }
    const fin = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), mat(0x4f78a8))
    fin.scale.set(0.25, 0.6, 1.6)
    fin.position.set(s * 2.2, -0.9, 2)
    fin.rotation.z = s * 0.9
    model.add(fin)
  }
  const flukes = new THREE.Group()
  flukes.position.set(0, 0.2, -W.length / 2 + 0.3)
  model.add(flukes)
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), mat(0x4f78a8))
    f.scale.set(1.8, 0.2, 0.8)
    f.position.set(s * 1.3, 0, -0.6)
    f.rotation.y = s * 0.4
    flukes.add(f)
  }
  const spout = new THREE.Object3D()
  ray.set(new THREE.Vector3(0, 4, W.length / 2 - 3.2), new THREE.Vector3(0, -1, 0))
  spout.position.copy(ray.intersectObject(body)[0].point)
  model.add(spout)
  return whaleActor(THREE, scene, tween, isAlive, model, spout, flukes)
}

/** The rigid Blender model uses local nodes for the blowhole and tail stock. */
export function makeGltfWhale(THREE, scene, tween, alive, gltf) {
  if (!gltf?.scene) return makeWhale(THREE, scene, tween, alive)
  const model = gltf.scene.clone(true)
  const spout = model.getObjectByName('spout')
  const flukes = model.getObjectByName('flukes')
  if (!spout || !flukes) return makeWhale(THREE, scene, tween, alive)

  // Stage disposal walks and disposes every mesh resource. Give each stage its own copies.
  const materials = new Map()
  const cloneMaterial = (material) => {
    if (!materials.has(material)) materials.set(material, material.clone())
    return materials.get(material)
  }
  model.traverse((obj) => {
    if (!obj.isMesh) return
    obj.geometry = obj.geometry.clone()
    obj.material = Array.isArray(obj.material) ? obj.material.map(cloneMaterial) : cloneMaterial(obj.material)
    obj.castShadow = true
  })
  return whaleActor(THREE, scene, tween, alive, model, spout, flukes)
}

function whaleActor(THREE, scene, tween, isAlive, model, spout, flukes) {
  const group = new THREE.Group()
  const pitch = new THREE.Group()
  pitch.add(model)
  group.add(pitch)
  const restY = SEA_Y - spout.getWorldPosition(new THREE.Vector3()).y + 0.17
  group.position.set(ZONES.whale.x, restY, ZONES.whale.z)
  group.rotation.y = Math.atan2(-ZONES.whale.x, -ZONES.whale.z)
  scene.add(group)
  const tailPitch = flukes.rotation.x
  let rise = 0, dive = 0, holdUntil = 0

  return {
    group, spout,
    update(dt, t, now, reduced) {
      const riseTarget = now < holdUntil ? 1 : 0
      rise += (riseTarget - rise) * (reduced ? 1 : 1 - Math.exp(-dt * 2))
      const diveTarget = riseTarget ? 0 : 4 * rise * (1 - rise)
      dive += (diveTarget - dive) * (reduced ? 1 : 1 - Math.exp(-dt * 7))
      group.position.y = restY + rise * (SIZES.whale.above - 0.45) + (reduced ? 0 : Math.sin(t * 0.8) * 0.1)
      pitch.rotation.x = dive * 0.44 - rise * 0.065
      flukes.rotation.x = tailPitch + (reduced ? 0 : Math.sin(t * 1.1) * 0.17)
    },
    /** The model is thinking: surface, with bubbles (more = longer, real ms). */
    think(ms, now) {
      holdUntil = Math.max(holdUntil, now + 2500)
      const n = Math.max(1, Math.min(6, Math.round(Math.log2(1 + (ms || 0) / 1000) * 1.6)))
      for (let i = 0; i < n; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.22 + Math.random() * 0.15, 8, 6), new THREE.MeshBasicMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0, depthWrite: false }))
        scene.add(b)
        const dx = (Math.random() - 0.5) * 2.5, dz = (Math.random() - 0.5) * 2.5, delay = i * 0.18
        const at = new THREE.Vector3()
        let emitted = false
        tween(1600 + delay * 1000, (p) => {
          const q = Math.max(0, (p * (1.6 + delay) - delay) / 1.6)
          if (!emitted && q > 0) {
            spout.getWorldPosition(at)
            emitted = true
          }
          b.position.set(at.x + dx * q, at.y + q * 2.4, at.z + dz * q)
          b.material.opacity = 0.8 * Math.sin(Math.PI * q)
        }).then(() => {
          if (!isAlive()) return
          scene.remove(b)
          b.geometry.dispose()
          b.material.dispose()
        })
      }
    },
    /** Advice: a glowing orb from the blowhole to a point (the dog's head). */
    async advise(to, now) {
      holdUntil = Math.max(holdUntil, now + 2200)
      const from = new THREE.Vector3()
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff1a8 }))
      const halo = new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, opacity: 0.35, depthWrite: false })
      orb.add(new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), halo))
      spout.getWorldPosition(orb.position)
      orb.scale.setScalar(0.001)
      scene.add(orb)
      await tween(1500, (p) => {
        const e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2
        spout.getWorldPosition(from)
        orb.position.lerpVectors(from, to, e)
        orb.position.y += 18 * e * (1 - e)
        orb.scale.setScalar(Math.max(0.001, Math.min(1, p * 5)))
      })
      if (!isAlive()) return
      await tween(250, (p) => orb.scale.setScalar(Math.max(0.001, 1 - p)))
      if (!isAlive()) return
      scene.remove(orb)
      orb.traverse((o) => { o.geometry.dispose(); o.material.dispose() })
    },
    /** End of a round: a soft rainbow over the spray. */
    async rainbow(now) {
      holdUntil = Math.max(holdUntil, now + 4000)
      const arcs = new THREE.Group()
      spout.getWorldPosition(arcs.position)
      arcs.rotation.y = group.rotation.y + Math.PI / 2
      const colors = [0xf3a0a0, 0xf5c98a, 0xf3e79a, 0xa9d8a0, 0x9cc4e8, 0xc0a8e0]
      const bands = colors.map((c, i) => {
        const m = new THREE.Mesh(new THREE.TorusGeometry(4 - i * 0.22, 0.11, 6, 40, Math.PI), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false }))
        arcs.add(m)
        return m
      })
      scene.add(arcs)
      await tween(3600, (p) => {
        spout.getWorldPosition(arcs.position)
        for (const m of bands) m.material.opacity = 0.75 * Math.sin(Math.PI * p)
      })
      if (!isAlive()) return
      scene.remove(arcs)
      for (const m of bands) { m.geometry.dispose(); m.material.dispose() }
    },
  }
}
