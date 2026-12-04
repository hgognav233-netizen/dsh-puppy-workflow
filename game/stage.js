/**
 * Puppy Workbench — the game island stage (v0.7, phase 1).
 *
 * Spec: docs/设计/设计-2026-11-29-游戏化小岛.md. The dog IS the AI: it goes where
 * the work happens on your computer; the whale (the model, on DeepSeek's servers)
 * only advises — a glowing orb from its blowhole before every step. Things the
 * AI leaves behind drop on the ground: click to read, "我看过了" to clear.
 *
 * Implements the stage interface the Workbench uses (sync / showWords / showFlows /
 * select / flash / context / dogs / dispose). World units are metres (layout.js);
 * the camera is fixed-angle in phase 1 (zoom, pan, double-click to close in).
 */
import * as THREE from '../vendor/three/build/three.module.min.js'
import { buildWorld } from './world.js'
import { route, routeLength, canStand } from './nav.js'
import { makeDog, makeGltfDog, makeHelperDog, makeWhale, makeGltfWhale, HELPER_BREEDS } from './actors.js'
import { DEFAULT_VIEW, SPOTS, ZONES, bedSlot, bedSpot, shedSpot, shedSlot, MAX_SHEDS } from './layout.js'
import {
  leadOf, roundsOf, roundKeyOf, dropsOf, fileNameOf, summaryOf, explainCommand, appOfCommand, folderLayout, planSteps, seenStore, tipStore,
} from './rules.js'
import { createUi, esc, badgeHtml } from './ui.js'

export { THREE }

export function webglAvailable() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2'))
  } catch {
    return false
  }
}

/** Optional art: the greyhound model (Task 8). Missing → placeholder dogs. */
export async function loadAssets(base) {
  let GLTFLoader
  try {
    ({ GLTFLoader } = await import('../vendor/three/examples/jsm/loaders/GLTFLoader.js'))
  } catch {
    return {}
  }
  const path = base + 'assets/'
  const load = (name) => new GLTFLoader().loadAsync(path + name + '.glb').catch(() => null)
  const loadHelper = async (breed) => {
    try {
      const bytes = await new THREE.FileLoader().setResponseType('arraybuffer').loadAsync(path + breed + '.glb')
      // Parsing the same bytes per helper gives each dog its own scene and skeleton.
      return [breed, () => new GLTFLoader().parseAsync(bytes, path)]
    } catch {
      return [breed, null]
    }
  }
  const [greyhound, whale, helpers] = await Promise.all([
    load('greyhound'), load('whale'), Promise.all(HELPER_BREEDS.map(loadHelper)),
  ])
  const assets = { helpers: Object.fromEntries(helpers) }
  if (greyhound) assets.greyhound = greyhound
  if (whale) assets.whale = whale
  return assets
}

const PITCH = (52 * Math.PI) / 180
const FOV = 30
const MIN_W = 5, MAX_W = 75
const WALK = { greyhound: 2.4, shiba: 2.0, corgi: 1.7, beagle: 2.0, pom: 1.8 }
const REACTIONS = {
  read: [
    { gestures: ['headTilt'], emote: '?', line: '这页写了什么？' },
    { gestures: ['sneeze'], line: '嗅嗅，读读这份文件' },
    { gestures: ['nod'], wag: 1.4, line: '让我闻闻这页' },
    { gestures: ['perk', 'headTilt'], line: '再仔细读一读' },
  ],
  search: [
    { gestures: ['headTilt'], emote: '?', line: '线索会在哪儿呢？' },
    { gestures: ['sneeze'], line: '嗅嗅，找找关键词' },
    { gestures: ['perk'], emote: '!', line: '顺着线索找找看' },
    { gestures: ['nod'], wag: 1.4, line: '这几份也搜搜看' },
  ],
  write: [
    { gestures: ['nod'], particle: 'dirt', line: '挖个坑，写进去' },
    { pose: 'idle', gestures: ['pounce'], line: '扑过去改一下！' },
    { pose: 'idle', gestures: ['bow'], emote: '♪', line: '刨一刨，开始写' },
    { gestures: ['wiggle', 'nod'], particle: 'dirt', line: '摆摆尾巴，种下去' },
  ],
  planted: [
    { gestures: ['hop'], emote: '♪', particle: 'petals', line: '写好啦，开花咯！' },
    { gestures: ['spin'], emote: '✨', line: '文件改好咯！' },
    { gestures: ['wiggle'], emote: '♥', line: '文件写好啦！' },
    { gestures: ['doubleHop'], particle: 'petals', line: '种下啦，改动存好了' },
  ],
  run: [
    { gestures: ['perk'], emote: '!' },
    { gestures: ['nod', 'wiggle'], wag: 1.3 },
    { gestures: ['headTilt'], emote: '♪' },
    { gestures: ['bow', 'perk'] },
  ],
  plug: [
    { gestures: ['perk'], emote: '!', line: (name) => `用 ${name} 试试看` },
    { gestures: ['nod'], line: (name) => `请 ${name} 搭把手` },
    { gestures: ['headTilt'], emote: '♪', line: (name) => `这一步用 ${name} 来做` },
  ],
  cloud: [
    { gestures: ['perk'], emote: '!', line: (name) => `呼叫云端的 ${name}` },
    { gestures: ['headTilt'], emote: '?', line: (name) => `连上云端的 ${name} 看看` },
    { gestures: ['nod'], wag: 1.2, line: (name) => `请云端的 ${name} 帮个忙` },
  ],
  web: [
    { gestures: ['perk'], emote: '!', line: '到网上看看！' },
    { gestures: ['headTilt'], wag: 1.5, line: '顺着网线找一找' },
    { gestures: ['nod', 'perk'], emote: '♪', line: '去网上捞点资料' },
    { gestures: ['wiggle'], line: '在码头等网页回来' },
  ],
  dispatch: [
    { gestures: ['perk'], emote: '♪', line: '汪！帮手来搭把手！' },
    { gestures: ['bow'], wag: 1.2, line: '来个帮手一起忙' },
    { gestures: ['hop', 'nod'], line: '分一点活给帮手' },
  ],
  board: [
    { gestures: ['nod'], line: '记到任务板上' },
    { gestures: ['headTilt'], emote: '?', line: '这件事也记一笔' },
    { gestures: ['perk', 'nod'], emote: '♪', line: '给待办板添一条' },
  ],
  ask: [
    { gestures: ['headTilt'], emote: '?', line: '可以问你一件事吗？' },
    { gestures: ['wiggle'], line: '有个问题想请教你' },
    { gestures: ['perk'], emote: '?', line: '听听你的想法？' },
  ],
  tool: [
    { gestures: ['perk'], emote: '!', line: '取个工具用用' },
    { gestures: ['nod'], line: '这一步用个工具' },
    { gestures: ['headTilt', 'nod'], line: '借工具搭把手' },
  ],
  callDone: [
    { gestures: ['nod'], line: '这一步做好啦' },
    { gestures: ['perk'], emote: '♪', line: '工具用完啦' },
    { gestures: ['wiggle'], wag: 1.2, line: '这一步收尾咯' },
  ],
  open: [
    { gestures: ['perk'], emote: '!', line: '我来啦，听你说！' },
    { gestures: ['headTilt'], line: '这回要做什么呀？' },
    { gestures: ['wiggle', 'nod'], emote: '♪', line: '准备好接新任务啦' },
  ],
  plan: [
    { gestures: ['nod'], line: '想想先做哪一步' },
    { gestures: ['headTilt'], emote: '?', line: '我来理一理步骤' },
    { gestures: ['perk', 'nod'], emote: '!', line: '排好顺序再出发' },
  ],
  approvalAsk: [
    { gestures: ['headTilt'], emote: '?', line: '这一步可以做吗？' },
    { gestures: ['wiggle'], line: '等你点个头' },
    { gestures: ['perk', 'headTilt'], emote: '?', line: '要你同意才能做哦' },
  ],
  approvalDone: [
    { gestures: ['doubleHop'], emote: '♥', line: '收到，可以继续啦！' },
    { gestures: ['spin'], emote: '♪', line: '谢谢你点头！' },
    { gestures: ['roll'], emote: '✨', line: '好嘞，这就接着做' },
  ],
  approvalDeclined: [
    { gestures: ['nod'], line: '收到，这一步先停下' },
    { gestures: ['headTilt'], line: '明白啦，先跳过这步' },
    { gestures: ['droop'], emote: '💧', line: '好，这一步不做了' },
  ],
  leadDone: [
    { gestures: ['hop'], path: 'circle', emote: '♪', line: '任务完成啦！' },
    { gestures: ['wiggle'], path: 'eight', emote: '♥', line: '交工咯，来收结果！' },
    { gestures: ['tailChase'], emote: '✨', particle: 'sparkles', line: '忙完啦，可以歇会儿' },
    { gestures: ['doubleHop', 'spin'], emote: '✨', line: '做好啦，给你看看！' },
  ],
  helperDone: [
    { gestures: ['nod'], emote: '♪', line: '帮手来交差！' },
    { gestures: ['hop'], line: '我那份做完啦' },
    { gestures: ['bow'], wag: 1.4, line: '帮忙的活儿收尾咯' },
  ],
  deliver: [
    { gestures: ['nod'], line: '把东西放到门口啦' },
    { gestures: ['bow'], emote: '♥', line: '做好的东西给你' },
    { gestures: ['hop'], emote: '♪', line: '送来啦，记得收哦' },
  ],
  message: [
    { gestures: ['perk'], emote: '♪', line: '捎个话过去' },
    { gestures: ['nod'], line: '递个消息给伙伴' },
    { gestures: ['wiggle'], line: '我来传一句话' },
  ],
  compact: [
    { gestures: ['yawn', 'stretch'], line: '整理一下记性' },
    { gestures: ['shake'], line: '把刚才的事理一理' },
    { gestures: ['stretch', 'nod'], emote: '♪', line: '记下要紧的几件事' },
  ],
  spawn: [
    { gestures: ['perk'], emote: '♪', line: '来帮忙啦！' },
    { gestures: ['hop'], line: '帮手到啦！' },
    { gestures: ['bow'], wag: 1.4, line: '我也来搭把手' },
  ],
  wait: [
    { gestures: ['headTilt'], emote: '?', line: '等帮手回个话' },
    { gestures: ['yawn'], line: '等伙伴把活做完' },
    { gestures: ['nod'], line: '先等等帮手' },
  ],
  other: [
    { gestures: ['perk'], line: '看看接下来做什么' },
    { gestures: ['headTilt'], emote: '?', line: '我来看看这一步' },
    { gestures: ['nod'], line: '收到这条新消息啦' },
  ],
  failed: [
    { gestures: ['droop'], emote: '💧', line: '呜，这一步没成' },
    { gestures: ['shake'], line: '哎呀，没成功' },
    { gestures: ['scratch'], line: '咦，这一步出错了' },
    { gestures: ['headTilt', 'droop'], emote: '?', line: '咦，哪里出了错？' },
  ],
}

const PET = ['headTilt', 'hop', 'wiggle', 'bow', 'roll', 'spin']
const PET_HAPPY = [
  { gesture: 'tailChase', line: '嘿嘿～尾巴停不下啦' },
  { gesture: 'roll', line: '嘿嘿～好开心呀' },
]
const IDLE = ['sniff', 'lookUp', 'headTilt', 'scratch', 'stretch', 'yawn', 'shake', 'wiggle', 'whale', 'flyer']
const TURN = Math.PI * 2
const idleDelay = () => 5000 + Math.random() * 4000

// Keep the choice itself independent of stage state. Only the dog's history is updated.
function chooseUnseen(list, recent, sample) {
  const choices = list.filter((entry) => !recent.includes(entry))
  const pool = choices.length ? choices : list
  return pool[Math.floor(sample * pool.length)]
}

export function pickVariant(rec, key, list, random = Math.random) {
  if (!list.length) return undefined
  const history = rec.variants ??= new Map()
  const recent = history.get(key) ?? []
  const choice = chooseUnseen(list, recent.slice(0, list.length >= 4 ? 2 : 1), random())
  history.set(key, [choice, ...recent.slice(0, 1)])
  return choice
}
const TIPS = {
  whale: '光点从鲸鱼飞向小狗：鲸鱼是大模型，在 DeepSeek 的服务器上，它告诉小狗下一步做什么。',
  bed: '花圃 = 你电脑上的文件夹。小狗闻花 = AI 在读里面的文件；种花 = 写文件。',
  pot: '花盆 = 不常用的文件夹，一个一盆，一个都不藏。',
  mill: '风车 = 在你电脑上跑命令。',
  shed: '工具棚 = 接到 AI 上的一个本机软件。',
  pier: '码头 = 上网。',
  door: '小屋门口 = 你。AI 要你同意、或把结果交给你时会来这里。',
  helper: '这只是 AI 派出去的帮手（子 Agent），和领队一起干活。',
  drop: '地上的东西可以点：看看 AI 留下了什么，看完点"我看过了"。',
}
const safeStorage = (() => {
  try { return window.localStorage } catch { return { getItem() { throw new Error('no storage') }, setItem() { throw new Error('no storage') } } }
})()
const hash = (text) => { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967295 }
const successfulWrite = (item) => item.type === 'call.end' && item.action === 'write' && item.status === 'ok'
let greyhoundOwner = null

export function createGameStage({ plainOf, fmt, rawOf, clipText }) {
  return class GameStage {
    constructor(host, hooks, assets = {}) {
      this.host = host
      this.hooks = hooks
      this.assets = assets
      this.alive = true
      this.reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
      this.dogs = new Map()           // actor id -> record (the Workbench reads .reads / .tools)
      this.stations = new Map()
      this.actorRows = new Map()
      this.processed = new Set()      // item ids already turned into steps
      this.queued = new Set()         // item ids waiting in some dog's queue
      this.shownDrops = new Map()     // drop id -> { drop, group, label, at }
      this.shedNames = []             // app name per shed slot
      this.shedByApp = new Map()
      this.shedInferred = new Set()
      this.tweens = new Set()
      this.idleTimeouts = new Set()
      this.particleBursts = new Set()
      this.dogFades = new Set()
      this.now = 0
      this.helperCount = 0
      this.started = false
      this.tips = tipStore(safeStorage)

      host.innerHTML = ''
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative'
      const renderer = new THREE.WebGLRenderer({ antialias: true })
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFShadowMap
      renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none'
      host.append(renderer.domElement)
      this.renderer = renderer

      const scene = new THREE.Scene()
      scene.background = new THREE.Color(0x8fd0d6)
      scene.add(new THREE.HemisphereLight(0xf4fbff, 0x8a9a70, 1.5))
      const sun = new THREE.DirectionalLight(0xfff4e2, 2.1)
      sun.position.set(-20, 40, 25)
      sun.castShadow = true
      Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 })
      sun.shadow.mapSize.set(2048, 2048)
      sun.shadow.bias = -0.0005
      scene.add(sun)
      this.scene = scene

      this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 600)
      this.view = { x: DEFAULT_VIEW.target.x, z: DEFAULT_VIEW.target.z, width: DEFAULT_VIEW.width }
      this.ui = createUi({ host, THREE, camera: this.camera, reduced: this.reduced })
      this.world = buildWorld(THREE, scene)
      this.flyers = ['Butterfly bodies', 'Gull bodies'].map((name) => scene.getObjectByName(name)).filter(Boolean)
      canStand(SPOTS.door) // build the walk map now, not on the first walk
      for (const L of this.world.labels) {
        const label = this.ui.label(L.text, L.anchor, L.dy, 'zone')
        if (L.key === 'pots') this.potShelfLabel = label
      }
      this.bedLabels = this.world.beds.map((bed) => this.ui.label('', bed.post, 1.6, 'zone'))
      this.shedLabels = []
      this.tween = (ms, fn) => this.tweenFn(ms, fn)
      // the Blender whale when it loaded (assets.whale), else the built-in one
      this.whale = this.assets.whale
        ? makeGltfWhale(THREE, scene, this.tween, () => this.alive, this.assets.whale)
        : makeWhale(THREE, scene, this.tween, () => this.alive)
      this.whale.group.userData.pick = { kind: 'whale', key: 'whale' }
      this.whaleLabel = this.ui.label('鲸鱼 = 大模型（DeepSeek 服务器上）', this.whale.group, 4.5, 'zone')
      this.selectRing = new THREE.Mesh(new THREE.RingGeometry(0.8, 0.95, 32), new THREE.MeshBasicMaterial({ color: 0xffcf3f, transparent: true, opacity: 0 }))
      this.selectRing.rotation.x = -Math.PI / 2
      this.selectRing.position.y = 0.03
      scene.add(this.selectRing)

      this.ray = new THREE.Raycaster()
      this.bindInput()
      this.resize = () => {
        if (!this.alive) return
        const w = host.clientWidth || 800, h = host.clientHeight || 500
        renderer.setSize(w, h, false)
        this.camera.aspect = w / h
        this.camera.updateProjectionMatrix()
        this.placeCamera()
      }
      this.ro = new ResizeObserver(() => this.resize())
      this.ro.observe(host)
      this.resize()

      let last = performance.now()
      const loop = (time) => {
        if (!this.alive) return
        const dt = Math.min(0.05, (time - last) / 1000)
        last = time
        this.frame(dt, time / 1000)
        this.raf = requestAnimationFrame(loop)
      }
      this.raf = requestAnimationFrame(loop)
      this.idleTimer = setInterval(() => this.idleTick(), 600)
      this.maybeIntro()
    }

    dispose() {
      if (!this.alive) return
      this.alive = false
      cancelAnimationFrame(this.raf)
      clearInterval(this.idleTimer)
      for (const timer of this.idleTimeouts) clearTimeout(timer)
      this.idleTimeouts.clear()
      this.ro.disconnect()
      this.unbind?.()
      // Abandon in-flight steps without signalling that their animations finished.
      this.tweens.clear()
      for (const remove of this.particleBursts) remove()
      for (const restore of this.dogFades) restore()
      if (greyhoundOwner === this) {
        this.greyhound.dispose()
        greyhoundOwner = null
      }
      this.ui.dispose()
      this.scene.traverse((o) => {
        o.geometry?.dispose()
        for (const material of [].concat(o.material ?? [])) material.dispose()
      })
      this.renderer.dispose()
      this.host.innerHTML = ''
      this.dogs.clear()
    }

    // ------------------------------------------------------------ time
    tweenFn(ms, fn, motion = true) {
      if (this.reduced && motion) ms = Math.min(ms, 150)
      if (!this.alive) return new Promise(() => {})
      if (ms <= 0) { fn(1); return Promise.resolve() }
      return new Promise((resolve) => this.tweens.add({ t0: this.now, ms, fn, resolve }))
    }
    wait(ms) { return this.tweenFn(ms, () => {}, false) }

    frame(dt, t) {
      this.now += dt * 1000
      for (const tw of [...this.tweens]) {
        const p = Math.min(1, (this.now - tw.t0) / tw.ms)
        tw.fn(p)
        if (p >= 1) { this.tweens.delete(tw); tw.resolve() }
      }
      this.whale.update(dt, t, this.now, this.reduced)
      this.world.update?.(dt, t, this.reduced)   // ambient life: grass, butterflies, gulls, water
      this.updateHover()
      for (const rec of this.dogs.values()) {
        rec.dog.update(dt, t, this.reduced)
        rec.mixer?.update(dt)
        if (rec.revealWhenReady && rec.dog.fx) this.showDog(rec, true, 250)
      }
      this.world.sails.rotation.z += dt * (this.millSpeed ?? 0.5)
      for (const shown of this.shownDrops.values()) {
        const ring = shown.ring
        if (!ring) continue
        const pulse = this.reduced ? 0 : Math.sin(t * 3 + shown.phase)
        const s = 1 + pulse * 0.1
        ring.scale.set(s, s, 1)
        ring.material.opacity = (shown.dim ? 0.25 : 0.55) + pulse * 0.2
      }
      if (this.selected) {
        const rec = this.dogs.get(this.selected)
        if (rec) this.selectRing.position.set(rec.dog.root.position.x, 0.03, rec.dog.root.position.z)
      }
      this.ui.frame()
      this.renderer.render(this.scene, this.camera)
    }

    // ------------------------------------------------------------ camera
    placeCamera() {
      const { x, z, width } = this.view
      const aspect = this.camera.aspect || 1.6
      const d = width / (2 * Math.tan((FOV * Math.PI) / 360) * aspect)
      this.camera.position.set(x, Math.sin(PITCH) * d, z + Math.cos(PITCH) * d)
      this.camera.lookAt(x, 0, z)
    }
    groundAt(clientX, clientY) {
      const box = this.renderer.domElement.getBoundingClientRect()
      const ndc = new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1)
      this.ray.setFromCamera(ndc, this.camera)
      const p = new THREE.Vector3()
      return this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? p : null
    }
    clampView() {
      this.view.width = Math.max(MIN_W, Math.min(MAX_W, this.view.width))
      const r = Math.hypot(this.view.x, this.view.z)
      if (r > 32) { this.view.x *= 32 / r; this.view.z *= 32 / r }
    }
    flyTo(x, z, width) {
      const from = { ...this.view }
      return this.tween(500, (p) => {
        const e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2
        this.view.x = from.x + (x - from.x) * e
        this.view.z = from.z + (z - from.z) * e
        this.view.width = from.width + (width - from.width) * e
        this.clampView()
        this.placeCamera()
      })
    }
    bindInput() {
      const el = this.renderer.domElement
      let drag = null
      const down = (e) => {
        this.clearHover()
        drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, start: this.groundAt(e.clientX, e.clientY) }
        el.setPointerCapture?.(e.pointerId)
      }
      const move = (e) => {
        if (!drag) { this.hover(e); return }
        if (!drag.start) return
        const p = this.groundAt(e.clientX, e.clientY)
        if (!p) return
        this.view.x -= p.x - drag.start.x
        this.view.z -= p.z - drag.start.z
        this.clampView()
        this.placeCamera()
        el.style.cursor = 'grabbing'
      }
      const up = (e) => {
        const moved = drag && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 5
        drag = null
        el.style.cursor = ''
        if (!moved && e.button === 0) this.click(e)
      }
      const wheel = (e) => {
        e.preventDefault()
        const before = this.groundAt(e.clientX, e.clientY)
        this.view.width *= Math.exp(e.deltaY * 0.0012)
        this.clampView()
        this.placeCamera()
        const after = this.groundAt(e.clientX, e.clientY)
        if (before && after) { this.view.x += before.x - after.x; this.view.z += before.z - after.z; this.clampView(); this.placeCamera() }
      }
      const dbl = (e) => {
        const p = this.groundAt(e.clientX, e.clientY)
        if (p) this.flyTo(p.x, p.z, Math.max(MIN_W, Math.min(this.view.width * 0.5, 9)))
      }
      const context = (e) => e.preventDefault()
      const leave = () => this.clearHover()
      el.addEventListener('pointerdown', down)
      el.addEventListener('pointermove', move)
      el.addEventListener('pointerup', up)
      el.addEventListener('pointerleave', leave)
      el.addEventListener('pointercancel', leave)
      el.addEventListener('wheel', wheel, { passive: false })
      el.addEventListener('dblclick', dbl)
      el.addEventListener('contextmenu', context)
      this.unbind = () => {
        el.removeEventListener('pointerdown', down)
        el.removeEventListener('pointermove', move)
        el.removeEventListener('pointerup', up)
        el.removeEventListener('pointerleave', leave)
        el.removeEventListener('pointercancel', leave)
        el.removeEventListener('wheel', wheel)
        el.removeEventListener('dblclick', dbl)
        el.removeEventListener('contextmenu', context)
      }
    }

    // ------------------------------------------------------------ picking
    pickAt(e) {
      const box = this.renderer.domElement.getBoundingClientRect()
      const ndc = new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1)
      this.ray.setFromCamera(ndc, this.camera)
      const find = (list) => {
        for (const hit of this.ray.intersectObjects(list, true)) {
          for (let o = hit.object; o; o = o.parent) if (o.userData.pick) return o.userData.pick
        }
        return null
      }
      return find([...this.shownDrops.values()].map((s) => s.group)) ??
        find([...this.dogs.values()].map((r) => r.dog.root)) ??
        find([this.whale.group]) ??
        find(this.world.picks.filter((o) => o.visible && (o.userData.pick.kind !== 'pot' || this.world.pots[Number(o.userData.pick.key)].station)))
    }
    hover(e) {
      const pick = this.pickAt(e)
      this.renderer.domElement.style.cursor = pick ? 'pointer' : 'grab'
      const rec = !this.reduced && pick?.kind === 'dog' ? this.dogs.get(pick.key) : null
      if (this.hoveredDog !== rec) this.clearHover()
      if (!rec) return
      this.hoveredDog = rec
      this.hoverPoint = [e.clientX, e.clientY]
      this.updateHover()
    }
    updateHover() {
      if (!this.alive || !this.hoverPoint || this.now < (this.nextHoverLook ?? 0)) return
      const point = this.groundAt(...this.hoverPoint)
      this.hoverPoint = null
      this.nextHoverLook = this.now + 100
      const rec = this.hoveredDog
      if (!point || !rec) return
      this.gaze(rec, 'hover', point)
      rec.dog.wagBoost(1)
    }
    clearHover() {
      if (this.hoveredDog) this.clearGaze(this.hoveredDog, 'hover')
      this.hoveredDog = null
      this.hoverPoint = null
    }
    click(e) {
      const pick = this.pickAt(e)
      if (!pick) { this.ui.closeCard(); return }
      if (pick.kind === 'dog') {
        this.hooks.onSelect(pick.key)
        const rec = this.dogs.get(pick.key)
        if (rec) this.pet(rec)
      }
      const box = this.host.getBoundingClientRect()
      const at = [e.clientX - box.left, e.clientY - box.top]
      const model = this.cardFor(pick)
      if (!model) return
      const card = this.ui.card(model, at)
      const shown = pick.kind === 'drop' ? this.shownDrops.get(pick.key) : null
      if (shown?.drop.kind === 'approval') shown.card = card
    }
    pet(rec) {
      if (!this.alive) return
      if (rec.asleep) {
        this.dogEmote(rec, '💤')
        this.playGestures(rec, ['perk'])
        return
      }
      if (!this.reduced) rec.dog.wagBoost(1.7)
      if (rec.running || rec.approvalPose || rec.dog.pose === 'beg') {
        this.dogEmote(rec, '♥')
        this.playGestures(rec, ['headTilt'])
        return
      }
      this.stopIdle(rec)
      const now = performance.now()
      rec.petClicks = (rec.petClicks ?? []).filter((t) => now - t <= 2000)
      rec.petClicks.push(now)
      if (rec.petClicks.length === 3) {
        rec.petClicks = []
        const { gesture, line } = pickVariant(rec, 'pet-happy', PET_HAPPY)
        this.dogEmote(rec, '✨')
        this.dogSay(rec, line)
        this.playGestures(rec, [gesture])
      } else {
        this.dogEmote(rec, '♥')
        this.playGestures(rec, [pickVariant(rec, 'pet', PET)])
      }
    }

    // ------------------------------------------------------------ Workbench interface
    context() {
      return {
        who: (id) => this.whoOf(id),
        whoByName: (name) => {
          for (const row of this.actorRows.values()) if (row.id === name || row.name === name) return this.whoOf(row.id)
          return clipText(name, 16) || fmt('helper')
        },
        station: (id) => this.stations.get(id),
        isLead: (id) => this.actorRows.get(id)?.role === 'lead',
      }
    }
    whoOf(id) {
      const row = this.actorRows.get(id)
      if (!row) return fmt('helper')
      if (row.role === 'lead') return fmt('lead')
      return clipText(row.name, 10) || fmt('helper')
    }
    showWords(on) { this.ui.setQuiet(!on) }
    showFlows() {}
    select(id) {
      this.selected = id
      this.selectRing.material.opacity = id && this.dogs.has(id) ? 0.9 : 0
    }
    flash(item) {
      const rec = this.dogs.get(item.actor ?? item.session)
      if (rec) this.ui.say('这一步', rec.dog.root, rec.dog.size.shoulder + 1.0, 1400)
      const place = this.placeOf(item)
      if (place) this.flyTo(place.x, place.z, Math.min(this.view.width, 14))
    }

    // ------------------------------------------------------------ data
    sync(data) {
      if (!this.alive) return
      this.data = data
      this.stations = new Map((data.stations ?? []).map((s) => [s.id, s]))
      this.actorRows = new Map((data.actors ?? []).map((r) => [r.id, r]))
      this.leadId = leadOf(data)
      if (!this.seen || this.seenRoot !== data.root) { this.seen = seenStore(safeStorage, data.root); this.seenRoot = data.root }
      const items = data.items ?? []
      const first = !this.started
      this.started = true

      this.layoutFolders(items)
      ;(data.actors ?? []).forEach((row) => this.ensureDog(row, first))
      for (const [id, rec] of this.dogs) {
        if (this.actorRows.has(id)) continue
        this.stopIdle(rec)
        if (this.hoveredDog === rec) this.clearHover()
        this.ui.drop(rec.tag)
        this.dogs.delete(id)
        this.showDog(rec, false)
      }

      const fresh = []
      for (const item of items) {
        if (this.processed.has(item.id)) continue
        this.processed.add(item.id)
        fresh.push(item)
        const rec = this.dogs.get(item.actor ?? item.session)
        if (!rec) continue
        if (item.type === 'call.start') rec.tools++
        if (item.type === 'call.end' && item.status === 'ok' && (item.action === 'read' || item.action === 'web-fetch')) rec.reads++
      }
      if (first) {
        this.restore(items)
      } else {
        for (const item of fresh) if (item.type !== 'approval.ask') this.queued.add(item.id)
        for (const step of planSteps(fresh)) {
          const rec = this.dogs.get(step.actor) ?? this.dogs.get(this.leadId)
          if (rec) this.enqueue(rec, step)
          else for (const item of step.items) this.queued.delete(item.id)
        }
        for (const row of data.actors ?? []) {
          const rec = this.dogs.get(row.id)
          if (rec && row.role !== 'lead' && row.state === 'done' && !rec.asleep && !rec.goingToSleep) {
            rec.goingToSleep = true
            this.enqueue(rec, { actor: row.id, items: [], important: false, minMs: 0, sleep: true })
          }
        }
      }
      this.refreshDrops()
      this.updateStory()
    }

    /** First open: put everything where it is now, no replay. */
    restore(items) {
      const ctx = this.context()
      for (const item of items) {
        if (item.type === 'call.start' && item.action === 'plug') {
          const st = this.stations.get(item.station)
          if (st?.place !== 'cloud') this.ensureShed(st?.name ?? 'app', false, false)
        }
        if (item.type === 'call.start' && item.action === 'run') {
          const app = appOfCommand(item.target ?? '')
          if (app) this.ensureShed(app, true, false)
        }
      }
      for (const row of this.data.actors ?? []) {
        const rec = this.dogs.get(row.id)
        if (!rec) continue
        const last = row.last ?? {}
        if (row.role !== 'lead' && row.state === 'done') { this.layDown(rec, true); continue }
        const item = { type: last.type, action: last.action, station: row.station, actor: row.id, target: last.target }
        const finished = row.role === 'lead' && (row.state === 'done' || last.type === 'task.end' || !last.type)
        const spot = finished || row.state === 'asking' ? SPOTS.door : this.placeOf(item) ?? SPOTS.door
        rec.dog.root.position.set(spot.x, 0, spot.z)
        rec.approvalPose = row.state === 'asking'
        rec.dog.play(row.state === 'asking' ? 'beg' : 'idle')
        const caption = row.state === 'waiting' ? fmt('waitingNow') : row.state === 'asking' ? fmt('askingNow') : (last.type ? plainOf(item, ctx) : fmt('idle'))
        this.hooks.onCaption(row.id, caption)
      }
    }

    // ------------------------------------------------------------ folders, sheds
    layoutFolders(items) {
      const layout = folderLayout([...this.stations.values()], items)
      this.layout = layout
      this.world.beds.forEach((bed, i) => {
        const id = layout.beds[i] ?? null
        if (bed.station === id) return
        bed.station = id
        this.ui.setText(this.bedLabels[i], this.stations.get(id)?.name ?? '', true)
        this.replaceFlowers(bed, items)
      })
      this.world.setPots(layout.pots, (object, show) => this.animateShelf(object, show))
      this.potByStation = new Map(layout.pots.map((id, i) => [id, this.world.pots[i]]))
      this.ui.setText(this.potShelfLabel, '其他文件夹（一盆一个）' + (layout.more > 0 ? ' · 还有 ' + layout.more + ' 个文件夹' : ''), true)
    }
    async replaceFlowers(bed, items) {
      const old = this.world.resetFlowers(bed)
      const flowers = bed.flowers
      bed.replanting = true
      if (bed.station) {
        for (const item of items) {
          if (!successfulWrite(item) || item.station !== bed.station) continue
          this.world.addFlower(bed, item.id)?.scale.setScalar(0.001)
        }
      }
      if (old.children.length) {
        const shrinking = old.children.map((flower) => ({ flower, from: flower.scale.x }))
        await this.tween(350, (p) => {
          for (const { flower, from } of shrinking) flower.scale.setScalar(Math.max(0.001, from * (1 - p)))
        })
        if (!this.alive) return
      }
      old.removeFromParent()
      old.traverse((o) => o.geometry?.dispose())
      if (bed.flowers !== flowers) return
      bed.replanting = false
      const growing = [...flowers.children]
      if (growing.length) this.tween(500, (p) => {
        if (bed.flowers !== flowers) return
        for (const flower of growing) flower.scale.setScalar(Math.max(0.001, p))
      })
    }
    async animateShelf(object, show) {
      const change = {}
      object.userData.shelfChange = change
      const from = object.scale.x
      const to = show ? 1 : 0.001
      object.visible = true
      await this.tween(500, (p) => {
        if (object.userData.shelfChange === change) object.scale.setScalar(from + (to - from) * p)
      })
      if (!this.alive || object.userData.shelfChange !== change) return
      object.visible = show
    }
    bedIndexOf(station) { return this.world.beds.findIndex((bed) => bed.station === station) }
    ensureShed(name, inferred, animate = true) {
      const existing = this.shedByApp.get(name)
      if (existing !== undefined) return existing
      const i = Math.min(this.shedNames.length, MAX_SHEDS - 1)
      this.shedByApp.set(name, i)
      if (this.shedNames.length >= MAX_SHEDS) {
        this.shedNames[i] = '其他软件'
        this.ui.setText(this.shedLabels[i], '其他软件', true)
        return i
      }
      this.shedNames.push(name)
      if (inferred) this.shedInferred.add(name)
      const shed = this.world.sheds[i]
      shed.name = name
      shed.group.visible = true
      if (animate) this.tween(600, (p) => shed.group.scale.setScalar(Math.max(0.001, p)))
      else shed.group.scale.setScalar(1)
      this.shedLabels[i] = this.ui.label(name, shed.group, 3.4, 'zone')
      return i
    }

    // ------------------------------------------------------------ dogs
    ensureDog(row, first) {
      let rec = this.dogs.get(row.id)
      if (rec) {
        this.ui.setText(rec.tag, this.whoOf(row.id))
        if (row.state !== 'asking' && rec.approvalPose) {
          rec.approvalPose = false
          if (rec.dog.pose === 'beg') rec.dog.play('idle')
        }
        return rec
      }
      const lead = row.role === 'lead'
      const n = lead ? 0 : this.helperCount++
      const breed = lead ? 'greyhound' : HELPER_BREEDS[n % HELPER_BREEDS.length]
      const collar = lead || n < HELPER_BREEDS.length ? -1 : Math.floor(n / HELPER_BREEDS.length) - 1
      let dog
      if (lead && this.assets.greyhound && !greyhoundOwner) {
        try {
          dog = makeGltfDog(THREE, this.assets.greyhound)
          this.greyhound = dog
          greyhoundOwner = this
        } catch (error) {
          console.warn('[puppy-workflow] greyhound model failed, placeholder used:', error)
        }
      }
      const loadHelper = this.assets.helpers?.[breed]
      if (!lead && loadHelper) {
        dog = makeHelperDog(THREE, breed, loadHelper, collar, () => this.alive && this.dogs.get(row.id) === rec)
      }
      dog ??= makeDog(THREE, breed, { lead, collar })
      dog.root.userData.pick = { kind: 'dog', key: row.id }
      const start = lead ? SPOTS.door : SPOTS.kennel
      dog.root.position.set(start.x, 0, start.z)
      this.scene.add(dog.root)
      rec = { id: row.id, dog, queue: [], running: false, reads: 0, tools: 0, asleep: false,
        idleSince: this.now, nextIdleAt: this.now + idleDelay() }
      rec.tag = this.ui.label(this.whoOf(row.id), dog.root, dog.size.shoulder + 0.7, 'tag')
      this.dogs.set(row.id, rec)
      this.showDog(rec, true)
      if (!first && !lead) {
        const leader = this.dogs.get(this.leadId)
        if (leader && !leader.asleep) {
          this.dogEmote(leader, '♪')
          if (!this.reduced) {
            const cue = {}
            this.gaze(leader, cue, dog.root.position)
            this.afterIdle(1000, () => this.clearGaze(leader, cue))
          }
        }
        this.tipOnce('helper', dog.root, 2)
      }
      return rec
    }
    async walk(rec, spot, rush, idleAction) {
      const active = () => this.alive && (!idleAction || this.idleActive(rec, idleAction))
      if (!active()) return
      const from = rec.dog.root.position.clone()
      const to = new THREE.Vector3(spot.x, 0, spot.z)
      const d = from.distanceTo(to)
      if (d < 0.2) {
        rec.dog.root.position.copy(to)
        return
      }
      // go round houses, beds and trees, keeping to the sandy paths (nav.js)
      const way = route(from, to)
      const legs = []
      let total = 0
      for (let i = 1; i < way.length; i++) {
        const a = way[i - 1], b = way[i], len = Math.hypot(b.x - a.x, b.z - a.z)
        legs.push({ a, b, len, start: total, heading: Math.atan2(b.x - a.x, b.z - a.z) })
        total += len
      }
      const root = rec.dog.root
      root.rotation.y = legs[0].heading
      if (this.reduced) {
        root.position.copy(to)
        root.rotation.y = legs[legs.length - 1].heading
        return
      }
      const speed = (WALK[rec.dog.breed] ?? 2) * (rush ? 2.6 : 1)
      if (idleAction) idleAction.pose = 'trot'
      rec.dog.play(rush ? 'sprint' : idleAction || rec.dog.breed === 'greyhound' ? 'trot' : 'walk')
      let leg = 0
      await this.tween((routeLength(way) / speed) * 1000, (p) => {
        if (!active()) return
        const s = p * total
        while (leg < legs.length - 1 && s > legs[leg].start + legs[leg].len) leg++
        const { a, b, len, start, heading } = legs[leg]
        const t = len ? Math.min(1, (s - start) / len) : 1
        root.position.set(a.x + (b.x - a.x) * t, 0, a.z + (b.z - a.z) * t)
        // turn smoothly into each new leg rather than snapping
        const turn = Math.atan2(Math.sin(heading - root.rotation.y), Math.cos(heading - root.rotation.y))
        root.rotation.y += turn * 0.25
      })
      if (!active()) return
      root.rotation.y = legs[legs.length - 1].heading
      rec.dog.play('idle')
    }
    face(rec, p) {
      const at = rec.dog.root.position
      rec.dog.root.rotation.y = Math.atan2(p.x - at.x, p.z - at.z)
    }
    /**
     * Where this dog naps: a loose, uneven cluster in front of the kennel door,
     * not a grid (user 2026-12-02: "整齐地趴着很怪"). Spots spiral outwards with
     * jitter, keep a body's length from other sleepers, stay on walkable ground,
     * and each dog lies its own way round. Seeded by the dog's id, so a reload
     * puts everyone back where they were. Freed again when the dog wakes.
     */
    sleepSpotFor(rec) {
      if (rec.sleepSpot) return rec.sleepSpot
      let seed = 0
      for (const ch of String(rec.id)) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0
      const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
      const length = rec.dog.size.length
      const others = [...this.dogs.values()].filter((r) => r !== rec && r.sleepSpot).map((r) => r.sleepSpot)
      const K = ZONES.kennel, door = { x: K.x + 0.2, z: K.z + 1.0 }
      const turn = rand() * TURN
      for (let i = 0; i < 60; i++) {
        const a = turn + i * 2.39996, r = 0.35 + 0.5 * Math.sqrt(i) + rand() * 0.3
        const p = { x: door.x + Math.sin(a) * r * 1.3, z: door.z + Math.abs(Math.cos(a)) * r * 0.9 + rand() * 0.2 }
        if (p.z < K.z + 0.8 || !canStand(p)) continue
        if (others.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < (o.length + length) * 0.42 + 0.12)) continue
        return (rec.sleepSpot = { ...p, length, heading: rand() * TURN })
      }
      // crowded: just off to the side, still not in a row
      return (rec.sleepSpot = { x: door.x + (rand() - 0.5) * 4, z: door.z + 1.5 + rand() * 1.5, length, heading: rand() * TURN })
    }
    layDown(rec, instant) {
      rec.asleep = true
      rec.goingToSleep = false
      rec.nextSleepAt = this.now + 10000 + Math.random() * 6000
      const spot = this.sleepSpotFor(rec)
      const root = rec.dog.root
      if (instant || this.reduced) {
        root.position.set(spot.x, 0, spot.z)
        root.rotation.y = spot.heading
      } else {
        // settle in: turn round into its own sleeping direction
        const from = root.rotation.y
        const delta = Math.atan2(Math.sin(spot.heading - from), Math.cos(spot.heading - from))
        this.tween(500, (p) => { if (rec.asleep) root.rotation.y = from + delta * p * (2 - p) })
      }
      rec.dog.play('sleep')
      return spot
    }
    wake(rec) {
      rec.asleep = false
      rec.sleepSpot = null
    }

    enqueue(rec, step) {
      rec.queue.push(step)
      if (rec.queue.length > 20) this.flush(rec)
      if (!rec.running) this.run(rec)
    }
    /** Way behind: jump to the latest state; drops still land (instantly). */
    flush(rec) {
      const waiting = rec.queue.splice(0, rec.queue.length - 1)
      for (const step of waiting) {
        for (const item of step.items) {
          this.queued.delete(item.id)
          if (successfulWrite(item)) this.plantAt(item)
        }
      }
      this.refreshDrops()
    }
    async run(rec) {
      this.stopIdle(rec)
      rec.running = true
      try {
        while (rec.queue.length && this.alive) {
          const step = rec.queue.shift()
          const rush = rec.queue.length > 8
          if (rush && !step.important && rec.queue.length) {
            for (const item of step.items) this.queued.delete(item.id)
            continue
          }
          try {
            await this.runStep(rec, step, rush)
          } catch (error) {
            if (!this.alive) return
            console.warn('[puppy-workflow]', error)
          }
          if (!this.alive) return
          for (const item of step.items) this.queued.delete(item.id)
          this.refreshDrops()
        }
      } finally {
        if (this.alive) {
          rec.running = false
          rec.idleSince = this.now
          rec.nextIdleAt = this.now + idleDelay()
        }
      }
    }

    /** Where on the island an item happens. */
    placeOf(item) {
      if (!item) return null
      const type = item.type, action = item.action
      if (type === 'task.open' || type === 'task.end' || type === 'approval.ask' || type === 'approval.done' || type === 'deliver') return SPOTS.door
      if (type === 'call.start' && action === 'ask') return SPOTS.door
      if (type === 'actor.spawn') return SPOTS.kennel
      if (action === 'run') {
        const app = appOfCommand(item.target ?? '')
        const i = this.shedByApp.get(app)
        return i === undefined ? SPOTS.mill : shedSpot(i)
      }
      if (action === 'web-search' || action === 'web-fetch') return SPOTS.pier
      if (action === 'plug') {
        const st = this.stations.get(item.station)
        if (st?.place === 'cloud') return SPOTS.pier
        const i = this.shedByApp.get(st?.name ?? 'app')
        return i === undefined ? SPOTS.work : shedSpot(i)
      }
      if (action === 'read' || action === 'write' || action === 'search') {
        const b = this.bedIndexOf(item.station)
        if (b >= 0) return bedSpot(b)
        const pot = this.potByStation?.get(item.station)
        if (pot) return { x: pot.group.position.x, z: pot.group.position.z + 1.3 }
        return SPOTS.work
      }
      return null
    }

    plantAt({ station, id }) {
      const b = this.bedIndexOf(station)
      if (b < 0) {
        const pot = this.potByStation?.get(station)
        if (pot) this.glowPot(pot)
        return null
      }
      const bed = this.world.beds[b]
      const f = this.world.addFlower(bed, id)
      if (!f) return null
      f.scale.setScalar(0.001)
      if (!bed.replanting) this.tween(800, (p) => {
        if (f.parent === bed.flowers) f.scale.setScalar(Math.max(0.001, 1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2))
      })
      return f
    }
    glowPot(pot) {
      this.tween(1800, (p) => { pot.ring.material.opacity = Math.sin(Math.PI * p) * 0.8 })
    }

    // ------------------------------------------------------------ dog reactions
    hasDog(rec) { return this.alive && this.dogs.get(rec.id) === rec }
    dogSay(rec, text) { this.ui.say(text, rec.dog.root, rec.dog.size.shoulder + 1, 1800) }
    dogEmote(rec, symbol) { this.ui.emote(symbol, rec.dog.emoteAnchor, 0.08) }

    showDog(rec, visible, delay = 0) {
      rec.revealWhenReady = visible && this.reduced && !rec.dog.fx
      if (rec.revealWhenReady) return
      const root = rec.dog.root
      const token = {}
      rec.dogFade = token
      const finish = () => {
        if (rec.dogFade !== token || !this.alive) return
        if (!visible) this.scene.remove(root)
        rec.restoreDogMaterials?.()
        rec.restoreDogMaterials = null
      }
      if (!this.reduced) {
        const from = visible ? 0.001 : root.scale.x
        const to = visible ? 1 : 0.001
        root.scale.setScalar(from)
        this.tween(visible ? 600 : 380, (p) => {
          if (rec.dogFade === token) root.scale.setScalar(from + (to - from) * Math.sin(p * Math.PI / 2))
        }).then(finish)
        return
      }
      if (!rec.restoreDogMaterials) {
        const materials = new Map()
        root.traverse((object) => {
          for (const material of [].concat(object.material ?? [])) {
            if (materials.has(material)) continue
            materials.set(material, { opacity: material.opacity, transparent: material.transparent })
            material.transparent = true
            material.needsUpdate = true
          }
        })
        rec.setDogOpacity = (opacity) => {
          rec.dogOpacity = opacity
          for (const [material, original] of materials) material.opacity = opacity * original.opacity
        }
        const restore = () => {
          for (const [material, original] of materials) {
            Object.assign(material, original)
            material.needsUpdate = true
          }
          rec.setDogOpacity = null
          this.dogFades.delete(restore)
        }
        rec.restoreDogMaterials = restore
        this.dogFades.add(restore)
      }
      const from = visible ? 0 : (rec.dogOpacity ?? 1)
      const to = visible ? 1 : 0
      rec.setDogOpacity(from)
      // The helper model is attached asynchronously and has its own quarter-second reveal.
      // Hold it transparent until that reveal finishes in reduced motion.
      this.tweenFn(delay + 150, (p) => {
        const fade = Math.max(0, (p * (delay + 150) - delay) / 150)
        if (rec.dogFade === token) rec.setDogOpacity(from + (to - from) * fade)
      }, false).then(finish)
    }

    gaze(rec, owner, point) {
      if (!this.hasDog(rec) || (this.hoveredDog === rec && owner !== 'hover')) return
      rec.gazeOwner = owner
      rec.dog.lookAt(point)
    }
    clearGaze(rec, owner) {
      if (rec.gazeOwner !== owner) return
      rec.gazeOwner = null
      if (this.hasDog(rec)) rec.dog.lookAt(null)
    }
    afterIdle(ms, callback) {
      const timer = setTimeout(() => {
        this.idleTimeouts.delete(timer)
        if (this.alive) callback()
      }, ms)
      this.idleTimeouts.add(timer)
    }

    async playGestures(rec, gestures, speed = 1, idleAction) {
      if (this.reduced || !this.hasDog(rec)) return
      const token = { idleAction }
      rec.gestureToken = token
      try {
        for (const name of gestures) {
          if (!this.hasDog(rec) || rec.gestureToken !== token) return
          await rec.dog.gesture(name, { speed })
        }
      } finally {
        if (rec.gestureToken === token) rec.gestureToken = null
      }
    }

    react(rec, key, { rush, pose, text, name, speed = 1.35 } = {}) {
      const choices = REACTIONS[key]
      const variant = rush ? choices[0] : pickVariant(rec, key, choices)
      const base = (!this.reduced && variant.pose) || pose
      if (base) rec.dog.play(this.reduced && base !== 'beg' ? 'idle' : base)
      const line = text ?? (typeof variant.line === 'function' ? variant.line(name) : variant.line)
      if (line) this.dogSay(rec, line)
      if (rush) return variant
      this.playGestures(rec, variant.gestures, speed)
      if (variant.emote) this.dogEmote(rec, variant.emote)
      if (!this.reduced && variant.wag) rec.dog.wagBoost(variant.wag)
      if (variant.particle) this.burst(rec, variant.particle)
      return variant
    }

    burst(rec, kind) {
      if (this.reduced || !this.hasDog(rec)) return
      const dirt = kind === 'dirt', petals = kind === 'petals'
      const geometry = dirt ? new THREE.BoxGeometry(0.075, 0.075, 0.075)
        : petals ? new THREE.PlaneGeometry(0.11, 0.075) : new THREE.OctahedronGeometry(0.077)
      const colors = dirt ? [0x885738, 0xb6784b] : petals ? [0xffafcc, 0xffdc86] : [0xffffff, 0xffe691]
      const materials = colors.map((color) => new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0, depthWrite: false, side: petals ? THREE.DoubleSide : THREE.FrontSide,
      }))
      const group = new THREE.Group()
      const dog = rec.dog
      const heading = dog.root.rotation.y
      const forward = dirt ? dog.size.length * 0.43 : 0
      group.position.copy(dog.root.position)
      group.position.x += Math.sin(heading) * forward
      group.position.z += Math.cos(heading) * forward
      const height = dirt ? 0.07 : dog.size.shoulder * 0.78
      const particles = Array.from({ length: dirt ? 8 : 10 }, (_, i) => {
        const angle = dirt ? heading + Math.PI + (Math.random() - 0.5) * 1.9 : Math.random() * TURN
        const speed = 0.5 + Math.random() * 1.2
        const mesh = new THREE.Mesh(geometry, materials[i % 2])
        mesh.scale.setScalar(0.65 + Math.random() * 0.65)
        mesh.position.y = height
        group.add(mesh)
        return { mesh, vx: Math.sin(angle) * speed, vz: Math.cos(angle) * speed, vy: 1.4 + Math.random() * 1.3 }
      })
      this.scene.add(group)
      const remove = () => {
        this.scene.remove(group)
        this.particleBursts.delete(remove)
        geometry.dispose()
        for (const material of materials) material.dispose()
      }
      this.particleBursts.add(remove)
      this.tween(780, (p) => {
        const t = p * 0.78
        for (const { mesh, vx, vy, vz } of particles) {
          mesh.position.set(vx * t, Math.max(0.025, height + vy * t - 3.2 * t * t), vz * t)
          mesh.rotation.set(t * vx * 5, t * vy * 4, t * vz * 5)
        }
        for (const material of materials) material.opacity = Math.min(1, p * 8, (1 - p) * 3)
      }).then(() => { if (this.alive) remove() })
    }

    async runStep(rec, step, rush) {
      const ctx = this.context()
      const dog = rec.dog
      if (step.sleep) {
        const spot = this.sleepSpotFor(rec)
        await this.walk(rec, spot, rush)
        if (!this.alive) return
        this.layDown(rec, false)
        return
      }
      const items = step.items
      const main = items.find((i) => i.type !== 'call.end') ?? items[0]
      if (!main) return
      const staleApproval = () => main.type === 'approval.ask' && this.actorRows.get(rec.id)?.state !== 'asking'
      if (staleApproval()) return
      const end = items.filter((i) => i.type === 'call.end').at(-1)
      const story = plainOf(end ?? main, ctx)
      this.hooks.onCaption(rec.id, story)
      this.storyNow = story
      this.updateStory()
      if (rec.asleep && main.type !== 'actor.spawn') { this.wake(rec); dog.play('idle') }

      // the whale advises before every real step (the model decides it)
      const advised = main.type === 'call.start' || main.type === 'task.end' || main.type === 'plan' || main.type === 'approval.ask'
      if (advised && !rush) {
        if (main.think) this.whale.think(main.think, this.now)
        dog.play('lookUp')
        dog.root.rotation.y = Math.atan2(ZONES.whale.x - dog.root.position.x, ZONES.whale.z - dog.root.position.z)
        const head = dog.head.getWorldPosition(new THREE.Vector3())
        await this.whale.advise(head.add(new THREE.Vector3(0, 0.4, 0)), this.now)
        if (!this.alive) return
        this.tipOnce('whale', dog.root, dog.size.shoulder + 1.6)
        dog.play('idle')
        if (staleApproval()) return
      }

      const call = main.type === 'call.start' || main.type === 'call.end'
      const app = call && main.action === 'run' ? appOfCommand(main.target ?? '') : null
      const st = call && main.action === 'plug' ? this.stations.get(main.station) : null
      let shed
      if (app) shed = this.ensureShed(app, true)
      else if (call && main.action === 'plug' && st?.place !== 'cloud') {
        shed = this.ensureShed(st?.name ?? 'app', false)
      }
      const spot = shed === undefined ? this.placeOf(main) : shedSpot(shed)
      if (spot) await this.walk(rec, spot, rush)
      if (!this.alive || staleApproval()) return
      const started = this.now
      const aim = (p) => this.face(rec, p)

      const failed = items.some((i) => i.type === 'call.end' && i.status === 'failed')
      const react = (key, options) => this.react(rec, key, { rush, ...options })
      switch (main.type) {
        case 'call.start': {
          if (main.action === 'read' || main.action === 'search') {
            const b = this.bedIndexOf(main.station)
            const flowers = b >= 0 ? bedSlot(b) : this.potByStation?.get(main.station)?.group.position
            if (flowers) aim(flowers)
            const count = items.filter((i) => i.type === 'call.start').length
            react(main.action, { pose: 'sniff', text: count > 1 ? `闻了 ${count} 朵花` : undefined })
            this.tipOnce(b >= 0 ? 'bed' : 'pot', dog.root, dog.size.shoulder + 1.6)
          } else if (main.action === 'write') {
            const b = this.bedIndexOf(main.station)
            const flowers = b >= 0 ? bedSlot(b) : this.potByStation?.get(main.station)?.group.position
            if (flowers) aim(flowers)
            const variant = react('write', { pose: 'dig', speed: 2.9 })
            const prelude = !this.reduced && variant.pose === 'idle' ? 390 : 0
            if (prelude) {
              await this.wait(prelude)
              if (!this.alive) return
              dog.play('dig')
              this.burst(rec, 'dirt')
            }
            await this.wait((rush ? 300 : 900) - prelude)
            if (!this.alive) return
            if (end?.status === 'ok') {
              this.plantAt(end)
              react('planted', { pose: 'idle' })
            }
            this.tipOnce('bed', dog.root, dog.size.shoulder + 1.6)
          } else if (main.action === 'run') {
            if (app) {
              aim(shedSlot(shed))
              react('run', { pose: 'lookUp', text: `打开 ${app}（推测：通过命令）` })
              this.lightShed(shed)
              this.tipOnce('shed', dog.root, dog.size.shoulder + 1.6)
            } else {
              aim(ZONES.mill)
              const about = explainCommand(main.target ?? '', main.about ?? '')
              react('run', { pose: 'lookUp', text: about.source === 'none' ? '转风车' : about.text })
              this.millSpeed = 7
              this.tipOnce('mill', dog.root, dog.size.shoulder + 1.6)
            }
          } else if (main.action === 'plug') {
            if (st?.place === 'cloud') {
              aim(ZONES.islet)
              react('cloud', { pose: 'lookUp', name: st.name })
            } else {
              aim(shedSlot(shed))
              this.lightShed(shed)
              react('plug', { pose: 'lookUp', name: st?.name ?? '软件' })
              this.tipOnce('shed', dog.root, dog.size.shoulder + 1.6)
            }
          } else if (main.action === 'web-search' || main.action === 'web-fetch') {
            aim({ x: SPOTS.pier.x, z: 40 })
            react('web', { pose: 'lookUp' })
            this.tipOnce('pier', dog.root, dog.size.shoulder + 1.6)
          } else if (main.action === 'dispatch') {
            aim(SPOTS.kennel)
            react('dispatch', { pose: 'lookUp', speed: 1.8 })
          } else if (main.action === 'board') {
            react('board', { pose: 'lookUp' })
          } else if (main.action === 'ask') {
            aim(ZONES.house)
            react('ask', { pose: 'beg' })
          } else {
            react('tool', { speed: 2 })
          }
          break
        }
        case 'call.end':
          // a write's result arrives as its own step: the flower grows now
          if (successfulWrite(main)) {
            this.plantAt(main)
            react('planted', { pose: 'idle', speed: 2.4 })
          } else if (!failed) {
            const count = items.filter((i) => i.action === 'read' || i.action === 'search').length
            react('callDone', { speed: 1.5, text: count > 1 ? `闻了 ${count} 朵花` : undefined })
          }
          break
        case 'task.open':
          aim({ x: ZONES.house.x, z: ZONES.house.z })
          react('open', { pose: 'lookUp', speed: 1.6 })
          this.tipOnce('door', dog.root, dog.size.shoulder + 1.6)
          break
        case 'plan':
          react('plan', { pose: 'lookUp' })
          break
        case 'approval.ask':
          aim({ x: ZONES.house.x, z: ZONES.house.z })
          rec.approvalPose = true
          react('approvalAsk', { pose: 'beg' })
          this.tipOnce('door', dog.root, dog.size.shoulder + 1.6)
          break
        case 'approval.done':
          rec.approvalPose = false
          if (/allow|approve|accept/i.test(main.outcome ?? '')) {
            react('approvalDone', { pose: 'idle', speed: 1.8 })
          } else {
            react('approvalDeclined', { pose: 'idle', speed: 1.5 })
          }
          break
        case 'task.end':
          if (this.actorRows.get(rec.id)?.role === 'lead') {
            this.whale.rainbow(this.now)
            const variant = react('leadDone', { pose: 'idle' })
            await this.zoomies(rec, rush, variant.path)
            if (!this.alive) return
          } else {
            react('helperDone', { pose: 'happy' })
          }
          break
        case 'deliver':
          react('deliver', { pose: 'happy' })
          break
        case 'message.send':
          react('message', { pose: 'lookUp' })
          break
        case 'compact':
          react('compact', { pose: 'idle', speed: 3.6 })
          break
        case 'actor.spawn':
          react('spawn', { pose: 'happy' })
          break
        case 'agent.wait':
          react('wait', { pose: 'lookUp', speed: 1.8 })
          break
        default:
          react('other')
          break
      }
      if (failed) {
        await this.wait(rush ? 200 : 600)
        if (!this.alive) return
        react('failed', { pose: 'sad', speed: 1.5 })
      }
      const min = (main.type === 'call.end' && !failed ? 500 : step.minMs ?? 900) * (rush ? 0.4 : 1)
      const left = min - (this.now - started)
      if (left > 0) await this.wait(left)
      if (!this.alive) return
      this.millSpeed = 0.5
      if (dog.pose !== 'beg' && dog.pose !== 'sleep') dog.play('idle')
    }
    lightShed(i) {
      const shed = this.world.sheds[i]
      if (!shed) return
      this.tween(2400, (p) => { shed.glow.material.opacity = Math.sin(Math.PI * Math.min(1, p * 1.2)) * 0.9 })
    }
    async zoomies(rec, rush, path) {
      if (rush || this.reduced || !path) return
      const { x, z } = ZONES.plaza
      const root = rec.dog.root
      const start = root.position.clone()
      const eight = path === 'eight'
      const phase = eight ? -Math.PI / 4 : Math.atan2(start.z - z, start.x - x)
      const xAt = (a) => x + (eight ? Math.sin(a) * 1.8 : Math.cos(a) * 1.5)
      const zAt = (a) => z + (eight ? Math.sin(2 * a) * 0.9 : Math.sin(a) * 1.5)
      const entryX = xAt(phase), entryZ = zAt(phase)
      rec.dog.play('sprint')
      await this.tween(2200, (p) => {
        if (!this.hasDog(rec)) return
        const entry = Math.min(1, p / 0.15)
        const a = phase + Math.max(0, p - 0.15) / 0.85 * TURN * (eight ? 1 : 2)
        const px = p < 0.15 ? THREE.MathUtils.lerp(start.x, entryX, entry) : xAt(a)
        const pz = p < 0.15 ? THREE.MathUtils.lerp(start.z, entryZ, entry) : zAt(a)
        const dx = px - root.position.x, dz = pz - root.position.z
        if (dx || dz) {
          const angle = Math.atan2(dx, dz) - root.rotation.y
          root.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * 0.45
        }
        root.position.set(px, 0, pz)
      })
      if (!this.hasDog(rec)) return
      rec.dog.play('happy')
    }

    idleTick() {
      if (this.reduced || !this.alive) return
      const dogs = [...this.dogs.values()]
      const awake = dogs.filter((rec) => this.idleEligible(rec) && !rec.idleAction && rec !== this.hoveredDog)
      const rec = awake.filter((dog) => dog.nextIdleAt <= this.now)
        .sort((a, b) => a.nextIdleAt - b.nextIdleAt)[0]
      if (rec) {
        const at = rec.dog.root.position
        const peer = awake.find((other) => {
          if (other === rec || other.nextIdleAt > this.now + 1600) return false
          const d = at.distanceToSquared(other.dog.root.position)
          return d > 0.3 ** 2 && d <= 4 ** 2
        })
        if (peer && Math.random() < 0.42) this.idleSocial(rec, peer)
        else this.idleSolo(rec)
        return
      }
      const sleeper = dogs.find((dog) => dog.asleep && !dog.running && dog.nextSleepAt <= this.now)
      if (!sleeper) return
      this.dogEmote(sleeper, '💤')
      sleeper.nextSleepAt = this.now + 10000 + Math.random() * 6000
    }

    idleEligible(rec) {
      return this.hasDog(rec) && !rec.running && !rec.asleep && !rec.approvalPose && rec.dog.pose !== 'beg'
    }
    idleActive(rec, action) { return this.idleEligible(rec) && rec.idleAction === action }
    startIdle(rec) {
      rec.nextIdleAt = this.now + idleDelay()
      return rec.idleAction = {}
    }
    stopIdle(rec, action = rec.idleAction) {
      if (!action || rec.idleAction !== action) return
      rec.idleAction = null
      this.clearGaze(rec, action)
      if (this.idleEligible(rec)) {
        if (action.pose && rec.dog.pose === action.pose) rec.dog.play('idle')
        if (rec.gestureToken?.idleAction === action) {
          // A short ear perk blends out the active idle gesture when work interrupts it.
          rec.gestureToken = null
          rec.dog.gesture('perk', { speed: 4 })
        }
      }
      const peer = action.peer
      if (peer?.idleAction?.peer === rec) this.stopIdle(peer)
    }

    async idleSolo(rec) {
      const action = this.startIdle(rec)
      const from = rec.dog.root.position.clone()
      const wander = this.now - rec.idleSince > 6000
      const choice = pickVariant(rec, 'idle', wander ? [...IDLE, 'wander'] : IDLE)
      try {
        if (choice === 'wander') {
          const to = this.nearby(rec, from)
          if (!to) return
          await this.walk(rec, to, false, action)
          if (!this.idleActive(rec, action)) return
          await this.wait(950)
          if (this.idleActive(rec, action)) await this.walk(rec, from, false, action)
        } else if (choice === 'whale' || choice === 'flyer') {
          action.pose = 'lookUp'
          rec.dog.play(action.pose)
          const target = choice === 'flyer' && this.nearestFlyer(from)
          const point = target?.point ?? this.whale.group.getWorldPosition(new THREE.Vector3())
          this.face(rec, point)
          this.gaze(rec, action, point)
          let nextLook = this.now + 100
          const matrix = new THREE.Matrix4()
          await this.tween(1700, () => {
            if (!target || !this.idleActive(rec, action) || this.now < nextLook) return
            nextLook = this.now + 100
            target.mesh.getMatrixAt(target.index, matrix)
            target.mesh.localToWorld(point.setFromMatrixPosition(matrix))
            this.gaze(rec, action, point)
          })
        } else if (choice === 'sniff' || choice === 'lookUp') {
          action.pose = choice
          rec.dog.play(choice)
          await this.wait(1300)
        } else {
          await this.playGestures(rec, [choice], 1, action)
        }
      } finally {
        if (this.alive) this.stopIdle(rec, action)
      }
    }

    nearestFlyer(from) {
      const matrix = new THREE.Matrix4()
      const point = new THREE.Vector3()
      let nearest
      let distance = Infinity
      for (const mesh of this.flyers) {
        for (let index = 0; index < mesh.count; index++) {
          mesh.getMatrixAt(index, matrix)
          mesh.localToWorld(point.setFromMatrixPosition(matrix))
          const d = from.distanceToSquared(point)
          if (d >= distance) continue
          distance = d
          nearest = { mesh, index, point: point.clone() }
        }
      }
      return nearest
    }

    nearby(rec, from, avoid) {
      const start = Math.random() * TURN
      for (let i = 0; i < 8; i++) {
        const angle = start + i * TURN / 8
        const distance = 1 + Math.random()
        const to = new THREE.Vector3(from.x + Math.sin(angle) * distance, 0, from.z + Math.cos(angle) * distance)
        if (!canStand(to) || (avoid && to.distanceTo(avoid) < 1)) continue
        if ([...this.dogs.values()].some((other) => other !== rec && other.dog.root.position.distanceTo(to) < 0.85)) continue
        if (routeLength(route(from, to)) <= 3) return to
      }
      return null
    }

    async idleSocial(rec, peer) {
      const action = this.startIdle(rec), peerAction = this.startIdle(peer)
      action.peer = peer
      peerAction.peer = rec
      const first = rec.dog.root.position.clone(), second = peer.dog.root.position.clone()
      this.face(rec, second)
      this.face(peer, first)
      rec.dog.wagBoost(2)
      peer.dog.wagBoost(2)
      const mood = pickVariant(rec, 'greeting', ['♥', '♪', 'chase'])
      const turn = mood === 'chase' ? this.nearby(rec, first) : null
      const bend = turn && this.nearby(rec, turn, first)
      try {
        if (!bend || routeLength(route(second, turn)) > 4.5 || routeLength(route(bend, first)) > 3) {
          this.dogEmote(rec, mood === '♥' ? mood : '♪')
          await this.wait(900)
          return
        }
        await this.playGestures(rec, ['bow'], 1.15, action)
        if (!this.idleActive(rec, action) || !this.idleActive(peer, peerAction)) return
        await this.playGestures(peer, ['pounce'], 1.3, peerAction)
        if (!this.idleActive(rec, action) || !this.idleActive(peer, peerAction)) return
        const follow = async (dog, move, home, delay) => {
          if (delay) await this.wait(delay)
          for (const point of [turn, bend, home]) {
            if (!this.idleActive(dog, move)) return
            await this.walk(dog, point, false, move)
          }
        }
        await Promise.all([follow(rec, action, first, 0), follow(peer, peerAction, second, 430)])
      } finally {
        if (this.alive) this.stopIdle(rec, action)
      }
    }

    // ------------------------------------------------------------ drops
    refreshDrops() {
      const items = this.data?.items ?? []
      const all = dropsOf(items, this.leadId)
      this.drops = all
      this.rounds = roundsOf(items, this.leadId)
      // round.index counts the user's messages (0 = whatever came before the first one)
      const cur = this.rounds.at(-1)?.index ?? 0
      // Each actor row represents one current approval. An interrupted ask can
      // stay unresolved in the log when that actor starts asking again later.
      const latestApproval = new Map(all.filter((d) => d.kind === 'approval').map((d) => [d.actor, d]))
      // Files written into one folder in one round lie on the ground as ONE scroll
      // (a file badge with a count); everything else is one thing per event.
      const wanted = new Map()
      for (const drop of all) {
        if (drop.kind === 'approval') {
          if (latestApproval.get(drop.actor) !== drop || drop.resolved || this.actorRows.get(drop.actor)?.state !== 'asking') continue
        } else if (drop.round < cur - 2 || this.seen.has(drop.id) || this.queued.has(drop.item.id)) {
          continue
        }
        const key = drop.kind === 'file' ? `file:${drop.roundKey}:${drop.station}` : drop.id
        if (!wanted.has(key)) wanted.set(key, [])
        wanted.get(key).push(drop)
      }
      for (const [key, drops] of wanted) {
        const shown = this.shownDrops.get(key)
        const dim = drops[0].round < cur
        if (shown) {
          shown.drops = drops
          this.ui.setText(shown.label, this.dropIcon(drops), true)
          if (dim !== shown.dim) {
            shown.dim = dim
            if (!shown.arriving) {
              const from = shown.group.scale.x
              const to = dim ? 0.8 : 1
              this.tween(400, (p) => {
                if (this.shownDrops.get(key) === shown && shown.dim === dim) shown.group.scale.setScalar(from + (to - from) * p)
              })
            }
          }
          continue
        }
        this.showDrop(key, drops, this.started && this.dropsReady, dim)
      }
      for (const [key, shown] of this.shownDrops) if (!wanted.has(key)) this.hideDrop(key, shown)
      this.dropsReady = true
      let count = 0
      for (const shown of this.shownDrops.values()) if (shown.drop.kind !== 'approval') count += shown.drops.length
      this.ui.counter(count)
    }
    /** Label text for a drop badge (ui.js draws it): "kind" or "kind:count". */
    dropIcon(drops) {
      return drops.length > 1 ? `${drops[0].kind}:${drops.length}` : drops[0].kind
    }
    dropPlace(drop) {
      const h = hash(drop.id), h2 = hash(drop.id + 'z')
      if (drop.kind === 'result') return { x: ZONES.plaza.x + 1.2 + h * 1.2, z: ZONES.plaza.z - 0.6 + h2 }
      if (drop.kind === 'approval') return { x: ZONES.plaza.x - 1.6, z: ZONES.plaza.z - 0.8 }
      const base = this.placeOf(drop.item) ?? SPOTS.work
      return { x: base.x - 1.6 + h * 3.2, z: base.z + 0.4 + h2 * 1.2 }
    }
    async showDrop(key, drops, fly, dim) {
      const drop = drops[0]
      const group = this.makeDropMesh(drop.kind)
      group.userData.pick = { kind: 'drop', key }
      const at = this.dropPlace({ ...drop, id: key })
      group.position.set(at.x, 0, at.z)
      group.scale.setScalar(0.001)
      this.scene.add(group)
      const shown = { drop, drops, group, ring: group.userData.ring, phase: hash(key) * 6, dim, arriving: true }
      shown.label = this.ui.label(this.dropIcon(drops), group, drop.kind === 'approval' ? 1.9 : 1.0, 'icon')
      this.shownDrops.set(key, shown)
      if (fly) this.tipOnce('drop', group, 1.6)
      if (fly && !this.reduced && drop.kind !== 'approval') {
        const rec = this.dogs.get(drop.actor)
        const from = rec ? rec.dog.root.position.clone().setY(1) : new THREE.Vector3(at.x, 2, at.z)
        const to = group.position.clone()
        await this.tween(700, (p) => {
          if (this.shownDrops.get(key) !== shown) return
          group.position.lerpVectors(from, to, p)
          group.position.y = (1 - p) * from.y + Math.sin(Math.PI * p) * 1.6
          group.scale.setScalar(Math.max(0.001, (shown.dim ? 0.8 : 1) * Math.min(1, p * 1.4)))
        })
      } else {
        await this.tween(400, (p) => {
          if (this.shownDrops.get(key) === shown) group.scale.setScalar(Math.max(0.001, (shown.dim ? 0.8 : 1) * p))
        })
      }
      if (!this.alive) return
      shown.arriving = false
    }
    async hideDrop(id, shown) {
      this.shownDrops.delete(id)
      if (shown.card) this.ui.closeCard(shown.card)
      this.ui.drop(shown.label, 300)
      const y0 = shown.group.position.y, s0 = shown.group.scale.x
      await this.tween(450, (p) => {
        shown.group.scale.setScalar(Math.max(0.001, s0 * (1 - p * p)))
        if (!this.reduced) shown.group.position.y = y0 + p * 0.6
      })
      if (!this.alive) return
      this.scene.remove(shown.group)
      shown.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose() })
    }
    makeDropMesh(kind) {
      const g = new THREE.Group()
      const m = (geo, color, y, rot) => {
        const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, flatShading: true }))
        mesh.position.y = y
        if (rot) mesh.rotation.set(...rot)
        mesh.castShadow = true
        g.add(mesh)
        return mesh
      }
      const color = { file: 0xf5d77a, error: 0xe5484d, result: 0xf2a7b8, approval: 0x7bb6de }[kind]
      if (kind === 'file') {
        m(new THREE.CylinderGeometry(0.13, 0.13, 0.55, 10), 0xfbf6ea, 0.14, [0, 0, Math.PI / 2])
        m(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 10), color, 0.14, [0, 0, Math.PI / 2])
      } else if (kind === 'error') {
        m(new THREE.OctahedronGeometry(0.3, 0), color, 0.32)
      } else if (kind === 'result') {
        m(new THREE.BoxGeometry(0.5, 0.42, 0.5), color, 0.21)
        m(new THREE.BoxGeometry(0.52, 0.44, 0.1), 0xffffff, 0.21)
        m(new THREE.BoxGeometry(0.1, 0.44, 0.52), 0xffffff, 0.21)
      } else {
        m(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 6), 0xc9b393, 0.6)
        m(new THREE.BoxGeometry(0.8, 0.45, 0.06), color, 1.15)
      }
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5 }))
      ring.rotation.x = -Math.PI / 2
      ring.position.y = 0.03
      g.add(ring)
      g.userData.ring = ring
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
      hit.position.y = kind === 'approval' ? 0.9 : 0.4
      g.add(hit)
      return g
    }
    markSeen(ids) {
      this.seen.add(ids)
      this.refreshDrops()
    }

    // ------------------------------------------------------------ cards
    cardFor(pick) {
      const ctx = this.context()
      if (pick.kind === 'drop') {
        const shown = this.shownDrops.get(pick.key)
        if (!shown) return null
        const { drop, drops } = shown
        const item = drop.item
        const ids = drops.map((d) => d.id)
        const seen = { label: '我看过了', primary: true, check: true, onClick: () => this.markSeen(ids) }
        const close = { label: '关闭' }
        if (drop.kind === 'file') {
          const st = this.stations.get(item.station)
          const files = [...new Set(drops.map((d) => fileNameOf(d.item)))]
          const times = drops.length
          return {
            title: files.length > 1 || times > 1 ? `它在这里改了 ${files.length} 个文件` : '它改了一个文件',
            icon: 'file',
            html: `<p>文件夹「${esc(st?.name ?? '?')}」${st?.detail ? `<small style="display:inline">（${esc(st.detail)}）</small>` : ''}里：</p><ul>${files.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` +
              (times > files.length ? `<small>一共写了 ${times} 次（有的文件改了不止一次）。</small>` : '') +
              '<p>花圃里每写一次就多一朵花，花会一直留着。</p>',
            raw: times === 1 ? rawOf(item) : '',
            actions: [close, seen],
          }
        }
        if (drop.kind === 'error') {
          let html = `<p>${esc(plainOf(item, ctx))}</p>`
          if (item.action === 'run') {
            const ex = explainCommand(item.target ?? '', item.about ?? '')
            html += `<p>这条命令的意思是：${esc(ex.text)}${ex.source === 'ai' ? '（AI 自己写的说明）' : ex.source === 'rule' ? '（按常见命令推断）' : ''}</p>`
          }
          if (item.detail) html += `<p>失败原因：${esc(clipText(item.detail, 160))}</p>`
          return { title: '有一步出错了', icon: 'error', html, raw: rawOf(item), actions: [close, seen] }
        }
        if (drop.kind === 'approval') {
          return { title: 'AI 在等你同意', icon: 'approval', html: `<p>${esc(plainOf(item, ctx))}</p><p>现在请回到 DSH 的对话里点"允许"或"拒绝"。你在那边决定后，这块牌子会自己收起来。</p>`, raw: rawOf(item), actions: [{ label: '知道了', primary: true }] }
        }
        if (drop.kind === 'result') return this.roundCard(drop.roundKey)
      }
      if (pick.kind === 'dog') {
        const row = this.actorRows.get(pick.key)
        const rec = this.dogs.get(pick.key)
        const lead = row?.role === 'lead'
        const html = lead
          ? '<p>它在你电脑的哪里干活，它就在哪里。每做一步之前，它都先抬头问海里的鲸鱼（大模型）。</p>'
          : '<p>复杂的活，AI 会派出帮手（子 Agent）一起干。帮手干完回狗窝睡觉。</p>'
        return {
          title: lead ? '这只小狗就是 AI' : `这是 AI 派出的帮手${row?.name ? '：' + row.name : ''}`,
          html: html + `<small>读了 ${rec?.reads ?? 0} 份东西 · 用了 ${rec?.tools ?? 0} 次工具</small>`,
          actions: [{ label: '知道了', primary: true }],
        }
      }
      if (pick.kind === 'bed' || pick.kind === 'pot') {
        const id = pick.kind === 'bed' ? this.world.beds[Number(pick.key)]?.station : this.world.pots[Number(pick.key)]?.station
        const st = id ? this.stations.get(id) : null
        if (!st) return { title: '一块空花圃', text: 'AI 用到常用的文件夹时，会在这里种花。', actions: [{ label: '知道了', primary: true }] }
        const items = this.data?.items ?? []
        const reads = items.filter((i) => i.type === 'call.end' && i.station === id && (i.action === 'read' || i.action === 'search')).length
        const writes = items.filter((i) => i.type === 'call.end' && i.station === id && i.action === 'write' && i.status === 'ok').length
        return {
          title: `${pick.kind === 'bed' ? '花圃' : '花盆'} = 你电脑上的文件夹「${st.name}」`,
          html: `<p>完整位置：${esc(st.detail || st.name)}</p><p>小狗闻花 = AI 在读这里的文件；种花 = 在这里写文件。</p><small>读过 ${reads} 次 · 写过 ${writes} 次</small>`,
          actions: [{ label: '知道了', primary: true }],
        }
      }
      if (pick.kind === 'shed') {
        const name = this.shedNames[Number(pick.key)]
        return {
          title: `工具棚 = 本机软件：${name ?? '?'}`,
          html: `<p>AI 通过插件（MCP，模型上下文协议）或命令用到这个软件时，小狗会走到棚前、门里亮灯。</p>${this.shedInferred.has(name) ? '<small>推测：是从命令里认出来的软件名。</small>' : ''}`,
          actions: [{ label: '知道了', primary: true }],
        }
      }
      if (pick.kind === 'place') {
        if (pick.key === 'crate') return this.crateCard()
        const texts = {
          house: ['小屋 = 你', `AI 要你同意、或者把结果交给你的时候，就会来门口。门口的${badgeHtml('result', true)}是它交给你的，点开是这一轮的小结。`],
          mill: ['风车 = 在你电脑上跑命令', `AI 每跑一条命令，风车就转快一阵。命令失败，地上会掉一个${badgeHtml('error', true)}，点开能看到这条命令是干什么的、为什么失败。`],
          pier: ['码头 = 上网', 'AI 上网搜索或打开网页时，小狗会到码头望向海那边。'],
          kennel: ['狗窝', '帮手（子 Agent）干完活回这里睡觉。'],
          islet: ['小浮岛 = 云端服务', 'AI 用到网上的服务（比如云端的 MCP 插件）时，小狗会望向这里。'],
        }
        // the texts above are trusted constants; house and mill carry inline badges
        const [title, text] = texts[pick.key] ?? ['', '']
        return title ? { title, html: `<p>${text}</p>`, actions: [{ label: '知道了', primary: true }] } : null
      }
      if (pick.kind === 'whale' || pick.key === 'whale') return this.whaleCard()
      return null
    }
    whaleCard() {
      return { title: '鲸鱼 = 大模型（AI 的"大脑"）', text: '它住在 DeepSeek 的服务器上，不在你电脑里。它不动手，只在每一步告诉小狗下一步做什么——就是那颗飞向小狗的光点。冒的泡泡越多，说明它这次真的想得越久。', actions: [{ label: '知道了', primary: true }] }
    }
    roundCard(key) {
      const round = this.rounds?.find((r) => roundKeyOf(r) === key)
      if (!round) return null
      const { index } = round
      const s = summaryOf(round)
      const list = (rows) => `<ul>${rows.join('')}</ul>`
      let html = round.open ? `<p>你说：「${esc(clipText(round.open.label || round.open.detail, 60))}」</p>` : ''
      if (round.end?.reply) html += `<p>AI 回答：${esc(clipText(round.end.reply, 160))}</p>`
      // one line per file, with how many times it was written
      const files = new Map()
      for (const f of s.files) {
        const key = f.station + '|' + f.file
        files.set(key, { ...f, times: (files.get(key)?.times ?? 0) + 1 })
      }
      html += '<h4>改了这些文件（确定）</h4>' + (files.size ? list([...files.values()].map((f) => `<li>${esc(f.file)}${f.times > 1 ? ` ×${f.times}` : ''} <small style="display:inline">在「${esc(this.stations.get(f.station)?.name ?? '?')}」</small></li>`)) : '<p>没有</p>')
      if (s.maybeFiles.length) html += '<h4>这些命令可能改了文件（推测）</h4>' + list(s.maybeFiles.map((m) => `<li>${esc(explainCommand(m.command, m.about).text)}<br><code>${esc(clipText(m.command, 90))}</code></li>`))
      if (s.commands.length) html += '<h4>跑了这些命令</h4>' + list(s.commands.map((c) => `<li>${esc(explainCommand(c.command, c.about).text)}${c.status === 'failed' ? badgeHtml('error', true) : ''}</li>`))
      if (s.errors.length) html += '<h4>出错</h4>' + list(s.errors.map((e) => `<li>${esc(clipText(e.text, 100))}</li>`))
      if (s.apps.length) html += `<h4>用到的软件</h4><p>${esc(s.apps.join('、'))}</p>`
      if (s.web.length) html += `<h4>上网</h4><p>${esc(s.web.join('、'))}</p>`
      const ids = this.drops.filter((d) => d.roundKey === key && d.kind !== 'approval').map((d) => d.id)
      return {
        title: index ? `第 ${index} 轮的小结` : '开头那段的小结',
        icon: 'result',
        html,
        note: '只有 AI 直接写的文件能确定；通过命令改的只能推测。',
        actions: [{ label: '关闭' }, { label: '这一轮都看过了', primary: true, check: true, onClick: () => this.collectRound(ids) }],
      }
    }
    crateCard() {
      const rounds = this.rounds ?? []
      const drops = this.drops ?? []
      const rows = [...rounds].reverse().map((round) => {
        const i = round.index
        const key = roundKeyOf(round)
        const s = summaryOf(round)
        const unseen = drops.some((d) => d.roundKey === key && d.kind !== 'approval' && !this.seen.has(d.id))
        return {
          html: `${i ? `第 ${i} 轮` : '开头'} · ${esc(clipText(round.open?.label ?? '（你第一句话之前）', 24))} · 改了 ${s.files.length} 个文件${s.errors.length ? ' · 出错 ' + s.errors.length : ''}${unseen ? '<span class="new">没看过</span>' : ''}`,
          onClick: () => { const m = this.roundCard(key); if (m) this.ui.card(m) },
        }
      })
      const earlier = rounds[0] && !rounds[0].open && rounds[0].items.length
      return { title: '木箱：以前每一轮', html: rows.length ? '' : '<p>还没有。</p>', rows, note: earlier ? '更早的记录没有载入。' : '', actions: [{ label: '关闭' }] }
    }
    /** "这一轮都看过了": the lead runs round with a basket, the drops go into the crate. */
    async collectRound(ids) {
      const captured = new Set(ids)
      const lead = this.dogs.get(this.leadId)
      const targets = [...this.shownDrops.values()].filter((s) => s.drops.some((d) => captured.has(d.id)))
      if (lead && !this.reduced && !lead.running) {
        this.stopIdle(lead)
        lead.running = true
        try {
          for (const shown of targets) {
            await this.walk(lead, { x: shown.group.position.x, z: shown.group.position.z + 0.6 }, true)
            if (!this.alive) return
            this.markSeen(shown.drops.filter((d) => captured.has(d.id)).map((d) => d.id))
          }
          await this.walk(lead, SPOTS.crate, true)
          if (!this.alive) return
          lead.dog.play('happy')
        } finally {
          if (this.alive) {
            lead.running = false
            lead.idleSince = this.now
            lead.nextIdleAt = this.now + idleDelay()
          }
        }
        if (lead.queue.length) this.run(lead)
      }
      this.markSeen(ids)
    }

    // ------------------------------------------------------------ explanations
    tipOnce(key, anchor, dy) {
      if (!TIPS[key] || !this.tips.shouldShow(key)) return
      if (this.tipShown?.has(key)) return
      ;(this.tipShown ??= new Set()).add(key)
      this.tips.shown(key)
      this.ui.tip(TIPS[key], anchor, dy)
    }
    maybeIntro() {
      let done = false
      try { done = safeStorage.getItem('puppy-workflow.intro') === 'done' } catch { /* show it */ }
      if (done) return
      this.ui.card({
        title: '小狗就是 AI',
        html: `<p>它在你电脑的哪里干活，它就在哪里。</p><p>海里的鲸鱼是大模型，住在 DeepSeek 的服务器上：它不动手，只告诉小狗下一步做什么——看那颗从鲸鱼飞向小狗的光点。</p><p>小狗干活会掉出东西：${badgeHtml('file', true)}改过的文件、${badgeHtml('error', true)}出的错、${badgeHtml('result', true)}交给你的结果、${badgeHtml('approval', true)}等你同意的事。点一下看是什么。</p><small>拖动平移 · 滚轮缩放 · 双击某处拉近 · 点任何东西看它代表什么</small>`,
        actions: [{ label: '知道了', primary: true, onClick: () => { try { safeStorage.setItem('puppy-workflow.intro', 'done') } catch { /* fine */ } } }],
      }, null, 'pwg-intro')
    }
    updateStory() {
      const items = this.data?.items ?? []
      const rounds = this.rounds ?? roundsOf(items, this.leadId)
      const cur = rounds.at(-1)
      const plan = cur ? [...cur.items].reverse().find((i) => i.type === 'plan') : null
      const doing = plan?.todos?.find((t) => t.status === 'in_progress')
      const text = doing ? `正在：${doing.content}` : this.storyNow
      if (text && text !== this.lastStory) { this.lastStory = text; this.hooks.onStory(text) }
    }
  }
}
