/**
 * Puppy Workbench — the HTML layer over the 3D island: place labels and speech
 * bubbles anchored to world positions (projected every frame, so a later
 * rotating camera needs nothing new), info cards, the "not seen yet" counter,
 * first-time tips and the one-time intro card. Everything fades; nothing pops.
 */

const CSS = `
/* Paper UI over the painted island (approved design 2026-11-30): warm paper,
   soft ink, terracotta (the roof) for primary actions and errors, coral (the
   lead's sweater) only as a small accent, moss for "done". Drops are drawn
   badges, not emoji, so they look the same on every computer. */
.pwg { --paper: #fbf7ef; --paper-2: #f3ecdf; --ink: #3b3631; --ink-2: #6b6258; --line: rgba(92, 72, 52, .16);
  --terra: #aa594b; --terra-ink: #8c4639; --coral: #e3887a; --moss: #5f7f4c; --amber: #e8b04f;
  --shadow: 0 4px 14px rgba(52, 40, 28, .18);
  position: absolute; inset: 0; pointer-events: none; overflow: hidden; font: 13px/1.6 "Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif; color: var(--ink); }
.pwg-lbl { position: absolute; transform: translate(-50%, -100%); white-space: nowrap; transition: opacity .5s ease; }
/* places: an opaque paper sign on a short post that ends at the anchor */
.pwg-lbl.zone { font-size: 12px; font-weight: 500; padding: 2px 10px; border-radius: 8px; background: var(--paper); color: var(--ink);
  box-shadow: 0 1px 3px rgba(52, 40, 28, .2); margin-top: -8px; }
.pwg-lbl.zone::after { content: ''; position: absolute; left: 50%; bottom: -8px; width: 2px; height: 8px; margin-left: -1px; background: var(--paper); }
/* dog names: a small dark plate */
.pwg-lbl.tag { font-size: 11px; font-weight: 700; padding: 0 7px; border-radius: 6px; background: rgba(59, 54, 49, .74); color: var(--paper); }
.pwg-lbl.say { background: #fffdf8; color: var(--ink); font-size: 13px; font-weight: 500; line-height: 1.45; max-width: 200px; white-space: normal; text-align: center;
  padding: 6px 12px; border-radius: 14px; box-shadow: var(--shadow); margin-top: -8px; }
.pwg-lbl.say::after { content: ''; position: absolute; left: 50%; bottom: -7px; margin-left: -7px; border: 7px solid transparent; border-bottom: 0; border-top-color: #fffdf8; }
.pwg-lbl.emote { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%;
  background: #fffdf8; color: var(--terra-ink); font-size: 15px; line-height: 1; box-shadow: var(--shadow);
  transform: translate(-50%, -100%) scale(.6);
  transition: opacity .22s ease, transform .32s cubic-bezier(.15, .95, .35, 1.45); }
.pwg-lbl.emote.show { transform: translate(-50%, -100%) scale(1); }
.pwg-lbl.emote.leaving { transform: translate(-50%, calc(-100% - 20px)) scale(1); transition: opacity .38s ease, transform .38s ease-out; }
.pwg .pwg-lbl.emote.still { transform: translate(-50%, -100%); transition: opacity .15s ease; }
.pwg-lbl.tip { background: var(--paper); color: var(--ink); font-size: 12px; line-height: 1.5; max-width: 240px; white-space: normal; padding: 7px 12px 8px;
  border-radius: 12px; box-shadow: var(--shadow); margin-top: -6px; }
.pwg-tipbadge { display: block; width: max-content; font-size: 11px; font-weight: 700; color: #7d3b33; background: #f6d3cb; border-radius: 6px; padding: 0 7px; margin-bottom: 3px; }
/* drops on the ground */
.pwg-lbl.icon { transform: translate(-50%, -50%); }
.pwg-drop { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 700; color: var(--ink); }
.pwg-drop.many { padding: 3px 8px 3px 3px; border-radius: 999px; background: var(--paper); box-shadow: 0 1px 4px rgba(52, 40, 28, .24); }
.pwg-badge { width: 26px; height: 26px; flex: none; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
  background: var(--paper); box-shadow: 0 2px 5px rgba(52, 40, 28, .26); }
.pwg-drop.many .pwg-badge { width: 20px; height: 20px; background: var(--paper-2); box-shadow: none; }
.pwg-badge svg { width: 13px; height: 13px; }
.pwg-badge.error { background: var(--terra); }
.pwg-badge.approval { background: var(--amber); box-shadow: 0 0 0 4px rgba(232, 176, 79, .35), 0 2px 5px rgba(52, 40, 28, .26); }
.pwg-badge.mini { width: 18px; height: 18px; vertical-align: -4px; margin: 0 2px; box-shadow: 0 1px 2px rgba(52, 40, 28, .22); }
.pwg-badge.mini svg { width: 10px; height: 10px; }
/* overlapping labels: the less important one fades out (see frame()) */
.pwg-lbl.pwg-clash { opacity: 0 !important; }
/* Immersive mode keeps the dogs' speech and emotes. */
.pwg-quiet .pwg-lbl:not(.say):not(.emote), .pwg-quiet .pwg-count { opacity: 0 !important; }
.pwg-count { position: absolute; right: 12px; top: 12px; display: inline-flex; align-items: center; gap: 7px; padding: 4px 12px 4px 10px; border-radius: 999px;
  background: var(--paper); box-shadow: 0 2px 8px rgba(52, 40, 28, .16); font-weight: 500; font-size: 12px; transition: opacity .4s; }
.pwg-count::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--coral); }
.pwg-count b { font-weight: 700; }
.pwg-card { position: absolute; width: 300px; max-height: calc(100% - 24px); overflow: auto; pointer-events: auto; background: var(--paper);
  border-radius: 16px; padding: 14px 16px 14px; box-shadow: 0 16px 40px rgba(52, 40, 28, .26);
  font-size: 13px; line-height: 1.6; opacity: 0; transform: translateY(6px); transition: opacity .25s ease, transform .25s ease; }
.pwg-card.show { opacity: 1; transform: none; }
.pwg-card-h { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
.pwg-card-h .pwg-badge { width: 28px; height: 28px; box-shadow: none; background: var(--paper-2); }
.pwg-card-h .pwg-badge.error { background: var(--terra); }
.pwg-card-h .pwg-badge.approval { background: var(--amber); box-shadow: none; }
.pwg-card h3 { margin: 0; font-size: 15px; font-weight: 700; line-height: 1.3; }
.pwg-card h4 { margin: 10px 0 3px; font-size: 12px; font-weight: 700; color: var(--ink-2); }
.pwg-card p { margin: 0 0 6px; }
.pwg-card ul { margin: 0 0 6px; padding-left: 18px; }
.pwg-card li { margin: 1px 0; }
.pwg-card li::marker { color: var(--coral); }
.pwg-card small { display: block; color: var(--ink-2); font-size: 12px; margin: 4px 0 6px; }
.pwg-card code { display: block; font: 11px/1.5 Consolas, monospace; color: var(--ink); background: var(--paper-2); border-radius: 8px; padding: 6px 8px; margin: 6px 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.pwg-card details { margin: 4px 0 2px; font-size: 12px; color: var(--ink-2); }
.pwg-card summary { cursor: pointer; width: max-content; border-radius: 6px; }
.pwg-card summary:focus-visible { outline: 2px solid var(--terra); outline-offset: 2px; }
.pwg-card .row { display: block; width: 100%; text-align: left; border: 0; border-bottom: 1px solid var(--line); background: transparent; padding: 7px 6px; font: inherit; cursor: pointer; color: inherit; border-radius: 8px; }
.pwg-card .row:hover { background: var(--paper-2); }
.pwg-card .new { font-size: 11px; font-weight: 700; color: #7d3b33; background: #f6d3cb; border-radius: 6px; padding: 0 7px; margin-left: 6px; }
.pwg-btns { display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px; }
.pwg-btns button { display: inline-flex; align-items: center; gap: 6px; height: 36px; border: 1px solid rgba(92, 72, 52, .18); background: transparent; border-radius: 999px;
  font: inherit; font-size: 13px; padding: 0 16px; cursor: pointer; color: var(--ink); transition: background .2s; }
.pwg-btns button:hover { background: var(--paper-2); }
.pwg-btns button.primary { background: var(--terra); border-color: var(--terra); color: #fff; font-weight: 700; }
.pwg-btns button.primary:hover { background: var(--terra-ink); }
.pwg-btns button svg { width: 12px; height: 12px; }
.pwg-btns button:focus-visible, .pwg-card .row:focus-visible { outline: 2px solid var(--terra); outline-offset: 2px; }
.pwg-intro { left: 14px; bottom: 14px; top: auto; width: min(440px, calc(100% - 28px)); }
@media (prefers-reduced-motion: reduce) { .pwg-lbl, .pwg-card, .pwg-count { transition-duration: .15s !important; } .pwg-card { transform: none; } }
`

/** Inline stroke icons for the drop badges (no emoji: they differ per computer). */
const ICONS = {
  file: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 1.5h5l3 3v10H4zM9 1.5v3h3" fill="none" stroke="#3b3631" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  error: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5v6" stroke="#fbf7ef" stroke-width="2.2" stroke-linecap="round"/><circle cx="8" cy="12.6" r="1.3" fill="#fbf7ef"/></svg>',
  result: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="7" width="11" height="7" rx="1" fill="none" stroke="#aa594b" stroke-width="1.5"/><path d="M1.8 4.6h12.4V7H1.8zM8 4.6V14M8 4.6C7 2.4 4.6 2.2 4.8 3.8M8 4.6c1-2.2 3.4-2.4 3.2-.8" fill="none" stroke="#aa594b" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  approval: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="#3b3631" stroke-width="1.5"/><path d="M8 4.8V8l2.2 1.4" fill="none" stroke="#3b3631" stroke-width="1.5" stroke-linecap="round"/></svg>',
}
const CHECK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
const DROP_NAMES = { file: '改过的文件', error: '出的错', result: '交给你的结果', approval: '等你同意' }

/** A drop badge as HTML; `mini` for use inside running text. */
export function badgeHtml(kind, mini = false) {
  if (!ICONS[kind]) return ''
  return `<span class="pwg-badge ${kind}${mini ? ' mini' : ''}" role="img" aria-label="${DROP_NAMES[kind]}">${ICONS[kind]}</span>`
}

/** Label content: drops are "kind" or "kind:count"; tips carry a small badge. */
function paint(el, text) {
  if (el.classList.contains('icon')) {
    const [kind, count] = String(text ?? '').split(':')
    el.innerHTML = Number(count) > 1
      ? `<span class="pwg-drop many">${badgeHtml(kind)}${Number(count)}</span>`
      : `<span class="pwg-drop">${badgeHtml(kind)}</span>`
  } else if (el.classList.contains('tip')) {
    el.innerHTML = text ? `<span class="pwg-tipbadge">第一次见</span>${esc(text)}` : ''
  } else {
    el.textContent = text
  }
}

const RANK = { say: 0, emote: 1, tip: 1, tag: 2, icon: 3, zone: 4 }
const rank = (L) => RANK[L.el.classList[1]] ?? 4

const esc = (text) => String(text ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

export function createUi({ host, THREE, camera, reduced }) {
  const root = document.createElement('div')
  root.className = 'pwg'
  const style = document.createElement('style')
  style.textContent = CSS
  root.append(style)
  host.append(root)
  const counter = document.createElement('div')
  counter.className = 'pwg-count'
  counter.style.opacity = '0'
  root.append(counter)

  const labels = new Set()
  const timers = new Set()
  const frames = new Set()
  const v = new THREE.Vector3()
  let card = null

  const later = (fn, ms) => {
    const id = setTimeout(() => { timers.delete(id); fn() }, ms)
    timers.add(id)
  }
  const nextFrame = (fn) => {
    const id = requestAnimationFrame(() => { frames.delete(id); fn() })
    frames.add(id)
  }
  const afterPaint = (fn) => nextFrame(() => nextFrame(fn))

  const ui = {
    root,
    /** A label stuck to a world anchor (Object3D or Vector3), `dy` metres above it. */
    label(text, anchor, dy = 0, cls = 'zone') {
      const el = document.createElement('div')
      el.className = 'pwg-lbl ' + cls
      paint(el, text)
      el.style.opacity = '0'
      root.insertBefore(el, counter)
      const L = { el, anchor, dy, alive: true, text }
      labels.add(L)
      if (text) afterPaint(() => {
        if (!L.alive || L.textChanging) return
        el.style.opacity = '1'
        if (cls === 'emote') el.classList.add('show')
      })
      return L
    },
    setText(L, text, fade = false) {
      if (!L?.alive) return
      if (!fade) {
        if (L.text !== text) { L.text = text; paint(L.el, text) }
        return
      }
      L.nextText = text
      if (L.textChanging || L.text === text) return
      const apply = () => {
        L.textChanging = false
        if (!L.alive) return
        L.text = L.nextText
        paint(L.el, L.nextText)
        L.el.style.opacity = L.nextText ? '1' : '0'
      }
      L.textChanging = true
      if (L.el.style.opacity === '0') afterPaint(apply)
      else {
        L.el.style.opacity = '0'
        later(apply, reduced ? 150 : 500)
      }
    },
    /** Fade a label out, then remove it. */
    drop(L, ms = 500) {
      if (!L || !L.alive) return
      L.alive = false
      const duration = reduced ? 150 : ms
      L.el.style.transitionDuration = duration + 'ms'
      L.el.style.opacity = '0'
      later(() => { L.el.remove(); labels.delete(L) }, duration)
    },
    /** A bubble that fades away after `ms`. */
    say(text, anchor, dy, ms = 2200, cls = 'say') {
      const L = ui.label(text, anchor, dy, cls)
      later(() => ui.drop(L), ms)
      return L
    },
    emote(symbol, anchor, dy, ms = 1400) {
      const occupied = new Set()
      for (const L of labels) if (L.anchor === anchor && L.slot !== undefined) occupied.add(L.slot)
      let slot = 0
      while (occupied.has(slot)) slot++
      const L = ui.label(symbol, anchor, dy, 'emote')
      L.slot = slot
      L.offsetX = (slot % 2 ? -1 : 1) * (26 + Math.floor(slot / 2) * 26)
      L.el.setAttribute('aria-hidden', 'true')
      if (reduced) L.el.classList.add('still')
      const fade = reduced ? 150 : 380
      later(() => {
        if (!L.alive) return
        L.el.classList.add('leaving')
        ui.drop(L, fade)
      }, Math.max(reduced ? 150 : 320, ms - fade))
      return L
    },
    tip(text, anchor, dy) { return ui.say(text, anchor, dy, 6000, 'tip') },
    setQuiet(quiet) { root.classList.toggle('pwg-quiet', quiet) },
    counter(n) {
      counter.innerHTML = `还没看 <b>${Number(n)}</b>`
      counter.style.opacity = n > 0 ? '1' : '0'
    },
    /** Re-place every label for the current camera. */
    frame() {
      const w = host.clientWidth, h = host.clientHeight
      const placed = []
      for (const L of labels) {
        if (L.anchor.isObject3D) L.anchor.getWorldPosition(v)
        else v.copy(L.anchor)
        v.y += L.dy
        v.project(camera)
        const off = v.z > 1 || v.x < -1.2 || v.x > 1.2 || v.y < -1.2 || v.y > 1.2
        L.el.style.display = off ? 'none' : ''
        if (off) continue
        L.x = (v.x + 1) / 2 * w + (L.offsetX ?? 0)
        L.y = (1 - v.y) / 2 * h
        L.el.style.left = L.x.toFixed(1) + 'px'
        L.el.style.top = L.y.toFixed(1) + 'px'
        placed.push(L)
      }
      // Declutter: when labels overlap (a far-out camera), the less important one
      // fades out. Speech bubbles and tips first, then dog names, drops, places.
      placed.sort((a, b) => rank(a) - rank(b))
      const kept = []
      for (const L of placed) {
        L.w ??= L.el.offsetWidth
        L.h ??= L.el.offsetHeight
        if (L.text !== L.measured) { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; L.measured = L.text }
        const box = { l: L.x - L.w / 2, r: L.x + L.w / 2, t: L.y - L.h, b: L.y }
        const clash = rank(L) > 1 && kept.some((k) => box.l < k.r + 2 && box.r > k.l - 2 && box.t < k.b + 1 && box.b > k.t - 1)
        L.el.classList.toggle('pwg-clash', clash)
        if (!clash) kept.push(box)
      }
    },
    /**
     * Open a card. model = { title, icon?: 'file'|'error'|'result'|'approval', html?, text?, raw?, rows?: [{ html, onClick }], note?,
     *   actions: [{ label, primary?, check?, onClick }] }.
     * Placed next to `at` (screen px inside host) or bottom-left when absent.
     */
    card(model, at, cls = '') {
      ui.closeCard()
      const el = document.createElement('div')
      el.className = 'pwg-card ' + cls
      el.setAttribute('role', 'dialog')
      el.innerHTML = `<div class="pwg-card-h">${model.icon ? badgeHtml(model.icon) : ''}<h3>${esc(model.title)}</h3></div>` +
        (model.html ?? (model.text ? `<p>${esc(model.text)}</p>` : '')) +
        (model.raw ? `<details><summary>看原始记录</summary><code>${esc(model.raw)}</code></details>` : '') +
        (model.note ? `<small>${esc(model.note)}</small>` : '')
      if (model.rows?.length) {
        for (const row of model.rows) {
          const b = document.createElement('button')
          b.type = 'button'
          b.className = 'row'
          b.innerHTML = row.html
          b.onclick = () => { if (card === el) row.onClick() }
          el.append(b)
        }
      }
      const btns = document.createElement('div')
      btns.className = 'pwg-btns'
      for (const action of model.actions ?? [{ label: '知道了' }]) {
        const b = document.createElement('button')
        b.type = 'button'
        b.innerHTML = (action.check ? CHECK : '') + esc(action.label)
        if (action.primary) b.className = 'primary'
        b.onclick = () => {
          if (card !== el) return
          ui.closeCard()
          action.onClick?.()
        }
        btns.append(b)
      }
      el.append(btns)
      root.append(el)
      const w = host.clientWidth, h = host.clientHeight
      if (at && !cls.includes('pwg-intro')) {
        el.style.left = Math.max(8, Math.min(w - 308, at[0] + 14)) + 'px'
        el.style.top = Math.max(8, Math.min(h - el.offsetHeight - 8, at[1] - 20)) + 'px'
      } else if (!cls.includes('pwg-intro')) {
        el.style.left = '12px'
        el.style.bottom = '12px'
      }
      afterPaint(() => { if (card === el) el.classList.add('show') })
      card = el
      btns.querySelector('button')?.focus({ preventScroll: true })
      return el
    },
    closeCard(el = card) {
      if (!el || el !== card) return
      card = null
      el.style.pointerEvents = 'none'
      el.classList.remove('show')
      later(() => el.remove(), reduced ? 160 : 260)
    },
    get cardOpen() { return Boolean(card) },
    dispose() {
      for (const id of timers) clearTimeout(id)
      for (const id of frames) cancelAnimationFrame(id)
      timers.clear()
      frames.clear()
      root.remove()
      labels.clear()
      card = null
    },
  }
  return ui
}

export { esc }
