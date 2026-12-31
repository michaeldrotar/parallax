/**
 * Records the pictures on the front page, by playing the game.
 *   npm i --no-save playwright ffmpeg-static
 *   npm run media                      everything
 *   npm run media -- sphere phones     only these
 *   npm run media -- demo              only the demo video, from shots of its own
 * Writes public/media. Starts its own server and uses the installed Chrome.
 */
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

// @ts-ignore Installed only when recording.
const { chromium } = await import('playwright')
// @ts-ignore
const ffmpeg: string = (await import('ffmpeg-static')).default
const OUT = fileURLToPath(new URL('../public/media/', import.meta.url))
const server = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), logLevel: 'error', server: { port: 5391, hmr: false, watch: null } })
await server.listen()
const URL_ = `${server.resolvedUrls!.local[0]}play`
mkdirSync(OUT, { recursive: true })

interface Clip { name: string; at: string; warm?: number; secs?: number; poster?: number; size?: [number, number]; pilot: string; setup?: string }
/** `pilot` runs in the page before every frame and says where the pointer is: {x, y, down}. */
const RALLY = `
  let best = null
  for (const b of s.sim.balls) if (b.du < 0) { const l = s.sim.land(b, -0.96); if (!best || l.t < best.t) best = l }
  return best ? { ...at(-0.6, best.v), down: false } : null`
const CLIPS: Clip[] = [
  {
    name: 'dark', at: 'phase=1&at=0.5', warm: 2, secs: 8, poster: 0.45,
    pilot: `
      const b = s.sim.balls.find((b) => b.du < 0)
      return b ? { ...at(-0.6, s.sim.land(b, -0.96).v), down: false } : null`,
  },
  { name: 'court', at: 'phase=2&at=0.45', pilot: RALLY },
  { name: 'rally', at: 'phase=3&at=0.8', warm: 14, pilot: RALLY },
  { name: 'loop', at: 'phase=4&at=0.7', warm: 6, pilot: `return { ...at(0.52 * Math.cos(t * 0.9), 0.3 * Math.sin(t * 1.8)), down: true }` },
  {
    name: 'reactor', at: 'phase=5&at=0.75', warm: 8,
    pilot: `const n = s.sim.loose.filter((l) => l.ball); if (!n[0]) return null; const a = n[0].a; return { ...at(Math.cos(a) * 0.7, Math.sin(a) * 0.7), down: false }`,
  },
  {
    name: 'gathering', at: 'phase=6&at=0.8', warm: 9, secs: 9,
    pilot: `
      const m = s.sim, r = 5.4 * 1.21 ** m.next.size
      if (!m.ready || t < (mem.next ?? 0)) { const p = mem.p; return p && { ...p, down: false } }
      let best = -1e9, a = 0
      for (let k = 0; k < 72; k++) { const q = (k / 72) * 6.283, h = m.sight(q, r), v = (h.hit?.size === m.next.size ? 200 : 0) - h.d; if (v > best) { best = v; a = q } }
      if (mem.a === undefined) mem.a = a
      const d = Math.atan2(Math.sin(a - mem.a), Math.cos(a - mem.a)); mem.a += Math.max(-0.09, Math.min(0.09, d))
      mem.p = at(Math.cos(mem.a) * 80, Math.sin(mem.a) * 80)
      if (Math.abs(d) < 0.02) { mem.next = t + 0.75; return { ...mem.p, down: true } }
      return { ...mem.p, down: false }`,
  },
  {
    name: 'sphere', at: 'phase=7&at=0.72', warm: 3, secs: 10,
    pilot: `
      const k = s.peek
      if (!k.ready || t < (mem.next ?? 0)) return mem.p && { ...mem.p, down: false }
      const i = k.board.pieces.findIndex((q) => q && 'o' in q && !q.fixed && q.want !== q.o)
      if (i < 0) return null
      mem.next = t + 0.42; mem.p = s.where(i)
      return { ...mem.p, down: true }`,
  },
  { name: 'giant', at: 'phase=8&at=0.6', warm: 8, secs: 10, pilot: `return { x: W / 2, y: H * 0.8, down: s.breath.drawing(s.breath.t - 0.15) }` },
  {
    name: 'nova', at: 'phase=9&at=0.35', warm: 3.6, secs: 12, poster: 0.35, setup: `px.game.s.phaseTau = 0; px.host.go(9, true)`,
    pilot: `
      if (t < 9) return null
      const u = (t - 9) % 1.6, n = Math.floor((t - 9) / 1.6), A = n * 2.4
      const f = Math.min(1, u / 1.3), k = 1 - f
      return { x: W / 2 + Math.cos(A) * (120 + 330 * k), y: H / 2 + Math.sin(A) * (70 + 210 * k) + Math.sin(f * 3) * 40, down: u < 1.3 }`,
  },
  {
    name: 'hole', at: 'phase=10&at=0.62', warm: 3, secs: 10,
    pilot: `
      const u = t % 1.7, n = Math.floor(t / 1.7), A = 2.6 + n * 2.1, dir = n % 2 ? -0.8 : 0.72
      const f = Math.min(1, u / 0.7)
      const U = (H - 24) / 9.4, x = W / 2 + Math.cos(A) * U * 2.4, y = H / 2 + Math.sin(A) * U * 2.4
      return { x: x + Math.cos(A + dir) * 1.4 * U * f, y: y + Math.sin(A + dir) * 1.4 * U * f, down: u > 0.04 && u < 0.85 }`,
  },
  {
    name: 'sky', at: 'phase=7&at=0.4', warm: 0.2, secs: 10, size: [1280, 720], poster: 0.8,
    setup: `px.app.sky = true; px.redraw(); await new Promise((r) => setTimeout(r, 400))`,
    pilot: `
      const m = px.host.overlay
      if (!m) return null
      if (!mem.list) {
        // Light one constellation a star at a time, starting where it begins.
        const g = px.game
        const con = 'Leo'
        mem.list = Object.keys(g.s.stars).filter((k) => k.startsWith(con + '.')).sort((a, b) => a.split('.')[1] - b.split('.')[1])
        mem.c = mem.list.length ? con : null
        for (const id of mem.list) delete g.s.stars[id]
        g.s.energy = 0; g.touch(); mem.i = 0
      }
      m.goal = null; m.inset = { left: 0, bottom: 0 }
      const e = Math.min(1, t / 10), k = e * e * (3 - 2 * e)
      const c = mem.at ?? (mem.at = px.sky(mem.c))
      m.z = 26 - 13 * k; m.x = c.x - 1 + 12 * k; m.y = c.y + 3 * (1 - k)
      if (t > 1 + mem.i * 0.33 && mem.i < 40) { mem.i++; const g = px.game; g.s.energy = 1e200; const id = g.affordable().filter((x) => x.startsWith(mem.c + '.') && !g.rank(x))[0]; if (id) g.buy(id); g.s.energy = 0 }
      return null`,
  },
]

const want = process.argv.slice(2)
const on = (n: string) => !want.length || want.includes(n)
const browser = await chromium.launch({ channel: 'chrome', args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist'] })

async function open(query: string, viewport: { width: number; height: number }, scale = 1, mobile = false) {
  const c = await browser.newContext({ viewport, deviceScaleFactor: scale, isMobile: mobile, hasTouch: mobile })
  const p = await c.newPage()
  await p.addInitScript('window.__name = (f) => f') // tsx names functions with a helper the page lacks
  // Time stands still between frames and chance always falls the same way, so that every recording of the same game is the same.
  await p.addInitScript(() => {
    const next = requestAnimationFrame.bind(window), day = Date.now()
    let seed = 7
    Math.random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    // Dealt again for every frame, because loading a page and its sound use up chance at their own pace.
    ;(window as any).deal = (frame: number) => (seed = 7 + frame * 7919)
    performance.now = () => 0
    Date.now = () => day
    window.requestAnimationFrame = (f) => next(() => f(0))
  })
  p.on('pageerror', (e: Error) => console.log(query, e.message))
  await p.goto(`${URL_}?dev&${query}`)
  await p.addStyleTag({ content: '.dev,.toast,.line,.hint,.mute{display:none!important}' })
  await p.waitForFunction('window.px?.host?.scene')
  await p.evaluate('px.app.view = null; px.redraw()')
  return p
}

async function record(c: Clip) {
  const [w, h] = c.size ?? [1280, 800]
  const p = await open(c.at, { width: w, height: h })
  await p.evaluate(async ({ setup, pilot }: { setup?: string; pilot: string }) => {
    const { px, deal } = window as any
    const W = innerWidth
    const H = innerHeight
    const [gl, over] = [document.getElementById('view'), document.getElementById('over')] as HTMLCanvasElement[]
    const out = Object.assign(document.createElement('canvas'), { width: 960, height: Math.round((960 * H) / W) })
    const g = out.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    const Fn = Object.getPrototypeOf(async () => {}).constructor
    let dealt = 0
    deal(dealt)
    px.step(1 / 60)
    if (setup) await new Fn('px', setup)(px)
    const fly = new Function('px', 's', 't', 'mem', 'at', 'W', 'H', pilot)
    const mem = {}
    let t = 0
    let down = false
    let last = { x: W / 2, y: H / 2 }
    const send = (type: string) => gl.dispatchEvent(new PointerEvent(type, { clientX: last.x, clientY: last.y, pointerId: 1, pointerType: 'mouse', buttons: down ? 1 : 0, bubbles: true }))
    ;(window as any).shoot = (dt: number, keep: boolean) => {
      px.host.free = { left: 24, top: 24, right: W - 24, bottom: H - 24 }
      const to = fly(px, px.host.scene, t, mem, (x: number, y: number) => px.host.gfx.toScreen(x, y), W, H)
      if (to) {
        last = to
        send('pointermove')
        if (to.down !== down) {
          down = to.down
          send(down ? 'pointerdown' : 'pointerup')
        }
      }
      deal(++dealt)
      px.step(dt)
      t += dt
      if (!keep) return ''
      g.drawImage(gl, 0, 0, out.width, out.height)
      g.drawImage(over, 0, 0, out.width, out.height)
      return out.toDataURL('image/jpeg', 0.95)
    }
  }, { setup: c.setup, pilot: c.pilot })
  await p.evaluate((n: number) => { for (let i = 0; i < n; i++) (window as any).shoot(1 / 60, false) }, Math.round((c.warm ?? 4) * 60))
  const secs = c.secs ?? 8
  const run = (args: string[]) => spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', ...args], { stdio: ['pipe', 'inherit', 'inherit'] })
  const video = run(['-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', `${OUT}${c.name}.mp4`])
  const still = Math.round((c.poster ?? 0.6) * secs * 3) * 10
  for (let i = 0; i < secs * 30; i += 10) {
    const list: string[] = await p.evaluate(() => Array.from({ length: 10 }, () => ((window as any).shoot(1 / 60, false), (window as any).shoot(1 / 60, true))))
    list.forEach((d, k) => {
      const jpg = Buffer.from(d.split(',')[1], 'base64')
      video.stdin.write(jpg)
      if (i + k === still) run(['-q:v', '4', '-frames:v', '1', `${OUT}${c.name}.jpg`]).stdin.end(jpg)
    })
  }
  video.stdin.end()
  await new Promise((r) => video.on('close', r))
  await p.context().close()
  console.log(c.name)
}

async function phones() {
  const size = { width: 390, height: 844 }
  const list: [string, string, number][] = [
    ['phase=3&at=0.8', `setTimeout(() => { px.app.view = null; px.redraw() }, 1000)`, 9000],
    ['phase=7&at=0.7', `px.app.sky = true; px.redraw(); setTimeout(() => document.querySelectorAll('.menu-tabs button')[2].click(), 800)`, 3500],
    ['phase=5&at=0.6', `px.app.view = 'panel'; px.redraw()`, 4000],
  ]
  for (const [i, [q, js, wait]] of list.entries()) {
    const p = await open(q, size, 2, true)
    if (js) await p.evaluate(js)
    await p.waitForTimeout(wait)
    if (i === 0) await p.waitForFunction('px.host.scene.sim.balls.some((b) => Math.abs(b.u) < 0.4) && px.host.scene.sim.motes.length')
    await p.screenshot({ path: `${OUT}phone-${i + 1}.jpg`, quality: 80 })
    await p.context().close()
  }
  console.log('phones')
}

async function preview() {
  const p = await open('phase=7&at=0.8', { width: 1200, height: 630 })
  await p.addStyleTag({ content: `#ui,#over{display:none}.name{position:fixed;left:64px;bottom:48px;color:#fff;font:600 84px/1 'Fraunces Variable',serif;text-shadow:0 0 40px #000,0 0 90px #000}.name img{display:block;width:132px;margin-bottom:30px;border-radius:29px;box-shadow:0 0 50px #000}.name small{display:block;margin-top:14px;font:400 27px 'Outfit Variable',sans-serif}` })
  await p.evaluate(() => {
    const { px, deal } = window as any
    for (let i = 0; i < 240; i++) {
      px.host.free = { left: 420, top: 10, right: 1190, bottom: 620 }
      deal(i)
      px.step(1 / 60)
    }
    document.body.insertAdjacentHTML('beforeend', '<div class="name"><img src="/apple-touch-icon.png" alt="">Parallax<br>Ascension<small>An idle game that starts in the dark</small></div>')
  })
  await p.waitForFunction('document.fonts.status === "loaded" && document.querySelector(".name img").complete')
  await p.screenshot({ path: `${OUT}preview.jpg`, quality: 84 })
  await p.context().close()
  console.log('preview')
}

interface Shot { name: string; at: string; warm?: number; when?: string; secs: number; setup?: string; pilot: string; page?: boolean; close?: [number, number] }
/** Opens the star map with every constellation of the phase finished but for these stars, and powers of many colours. */
const MAP = (...open: string[]) => `
  const g = px.game
  for (const k of Object.keys(g.s.stars)) if (!k.startsWith('gate.')) g.s.stars[k] = 9
  for (const con of g.s.phase === 8 ? ['Sco', 'Hya', 'CMa', 'Phe', 'CMi'] : ['Pav', 'Vel', 'Col']) px.sky(con).stars.forEach((_, i) => (g.s.stars[con + '.' + i] = 9))
  for (const id of ${JSON.stringify(open)}) delete g.s.stars[id]
  Object.assign(g.s.choice, { 'set.2': 1, 'set.3': 2, 'set.4': 0, 'set.5': 0, 'set.6': 1, 'set.7': 1, 'set.8': 0, Sco: 2, Hya: 0, CMa: 1, Phe: 0, CMi: 1 })
  g.touch(); g.see()
  px.app.sky = true; px.redraw(); await new Promise((r) => setTimeout(r, 400))
  px.host.overlay.picked = null; px.host.overlay.goal = null; px.redraw()`
/**
 * The demo video, shot by shot. `page` films the whole page with a pointer, for the interface; the
 * rest films the scene alone. `close` is how far the scene reaches past the frame, first and last.
 * `when` holds the camera until it is true.
 */
const DEMO: Shot[] = [
  {
    name: 'sphere', at: 'phase=7&at=0.8', warm: 3, secs: 2.4, close: [0, 40],
    // One turn of one mirror from the end of a puzzle.
    when: `(() => {
      const { ready, board } = px.host.scene.peek, all = board.pieces.filter(Boolean)
      const off = all.filter((q) => 'o' in q && !q.fixed && q.want !== q.o)
      return ready && off.length === 1 && (off[0].want - off[0].o + 6) % 6 === 1 && all.filter((q) => q.kind === 'goal').length > 2
    })()`,
    pilot: CLIPS.find((c) => c.name === 'sphere')!.pilot,
  },
  {
    name: 'stars', at: 'phase=8&at=0.9', warm: 2, secs: 3.8, page: true,
    setup: MAP('Sco.11', 'Sco.12', 'Sco.13'),
    pilot: `
      const g = px.game, m = px.host.overlay, open = [11, 12, 13]
      const next = open.find((i) => !g.rank('Sco.' + i)), k = Math.min(1, t / 3.8)
      g.s.energy = next ? g.cost('Sco.' + next) : 0
      if (!mem.set) { mem.set = 1; WIDE(m); m.x = 38.5; m.y = -33; m.goal = null }
      m.z = 17 + 6 * k * k * (3 - 2 * k)
      const star = (i) => () => m.g.toScreen(px.sky('Sco').stars[i].x, px.sky('Sco').stars[i].y)
      return hand(t, [{ at: 0.1, x: W * 0.74, y: H * 0.66 }, { at: 0.85, x: W * 0.43, y: H * 0.62, drag: true }, ...open.map((i, k) => ({ at: 1.2 + k * 0.5, to: star(i), taps: 2 })), { at: 3.4, x: W * 0.84, y: H * 0.8 }])`,
  },
  { name: 'reactor', at: 'phase=5&at=0.9', warm: 8, secs: 2, close: [0, 40], pilot: CLIPS.find((c) => c.name === 'reactor')!.pilot },
  {
    name: 'power', at: 'phase=8&at=0.9', warm: 2, secs: 2.9, page: true,
    setup: MAP() + `; px.host.overlay.onMark({ kind: 'power', id: 'Sco', k: 2 })`,
    pilot: `
      const card = (k) => () => { const r = document.querySelectorAll('.power')[k].getBoundingClientRect(); return { x: r.left + r.width * 0.7, y: r.top + r.height * 0.6 } }
      return hand(t, [{ at: 0, x: W * 0.49, y: H * 0.93 }, { at: 0.5, to: card(1), taps: 1 }, { at: 1.7, to: card(2), taps: 1 }, { at: 3.1, x: W * 0.5, y: H * 0.8 }])`,
  },
  { name: 'nova', at: 'phase=9&at=0.35', warm: 4.8, secs: 1.8, setup: `px.game.s.phaseTau = 0; px.host.go(9, true)`, pilot: 'return null' },
  { name: 'hole', at: 'phase=10&at=0.5', warm: 3, secs: 1.9, close: [80, 130], pilot: CLIPS.find((c) => c.name === 'hole')!.pilot },
  {
    name: 'sky', at: 'phase=9&at=0.95', warm: 2, secs: 3.2, page: true,
    setup: MAP(),
    pilot: `
      const m = px.host.overlay, e = Math.min(1, t / 3.2), k = e * e * (3 - 2 * e)
      if (!mem.set) { mem.set = 1; WIDE(m); mem.n = 0 }
      m.goal = m.picked = null
      m.z = 11 * (3.6 / 11) ** k; m.x = -16 + 14 * k; m.y = -5
      const [when, id, to] = [[0.1, 'set.5', 1], [0.8, 'set.7', 0], [1.5, 'set.4', 2]][mem.n] ?? []
      if (t >= when) { mem.n++; m.fuse(id, () => px.game.choose(id, to)) }
      return null`,
  },
]

/** Films one shot of the demo, 960 x 540, into a file that has lost next to nothing. */
async function shoot(c: Shot, file: string) {
  const size = c.page ? { width: 800, height: 450 } : { width: 1280, height: 720 }
  const p = await open(c.at, size, c.page ? 2 : 1.5)
  await p.addStyleTag({ content: !c.page ? '#ui{display:none}' : '.sky-top,.sky-zoom,.tip,.menu-tabs,.menu>footer,.menu .note,.powers~.powers,.sky::before{display:none!important}.menu{top:8px!important;max-height:calc(100% - 16px)!important}' })
  await p.evaluate(async ({ setup, pilot, close, page }: { setup?: string; pilot: string; close: [number, number]; page: boolean }) => {
    const { px, deal } = window as any
    const W = innerWidth
    const H = innerHeight
    // Rewards and hints are too small to read here.
    if (!page) px.host.gfx.text = () => {}
    /** Where a hand is that goes from stop to stop, tapping or dragging. */
    const hand = (t: number, stops: { at: number; x: number; y: number; to?: () => { x: number; y: number }; taps?: number; drag?: boolean }[]) => {
      t += 1e-6 // A sum of frames falls just short of a round number.
      const i = stops.findIndex((s) => t < s.at)
      const b = stops[i < 0 ? stops.length - 1 : i]
      const a = i < 0 ? b : stops[Math.max(0, i - 1)]
      const start = a.at + (a.taps ?? 0) * 0.1
      const f = a === b ? 1 : Math.max(0, Math.min(1, (t - start) / (b.at - start)))
      const k = f * f * (3 - 2 * f)
      const [q, r] = [a.to?.() ?? a, b.to?.() ?? b]
      const bow = Math.sin(k * Math.PI) * 0.08
      const since = t - a.at
      return {
        x: q.x + (r.x - q.x) * k - (r.y - q.y) * bow, y: q.y + (r.y - q.y) * k + (r.x - q.x) * bow,
        down: b.drag ? f > 0 && f < 1 : Array.from({ length: a.taps ?? 0 }, (_, n) => since - n * 0.1).some((s) => s >= 0 && s < 1 / 30),
      }
    }
    /** The map without its list, over the whole frame. */
    const WIDE = (m: object) => {
      Object.defineProperty(m, 'inset', { configurable: true, get: () => ({ left: 0, bottom: 0 }), set: () => {} })
      document.head.insertAdjacentHTML('beforeend', '<style>.menu{display:none!important}</style>')
    }
    const Fn = Object.getPrototypeOf(async () => {}).constructor
    let dealt = 0
    deal(dealt)
    px.step(1 / 60)
    if (setup) await new Fn('px', setup)(px)
    const fly = new Function('px', 's', 't', 'mem', 'at', 'W', 'H', 'hand', 'WIDE', pilot)
    const mem: Record<string, unknown> = {}
    const clocks = new Map<Animation, number>()
    let t = 0
    let warm = true
    const arrow = document.createElement('div')
    arrow.style.cssText = 'position:fixed;left:0;top:0;z-index:99;pointer-events:none;display:none'
    arrow.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" style="display:block;margin:-2px 0 0 -4px;filter:drop-shadow(0 1px 3px #000)"><path d="M4 2l15.5 11.2-7 1.1 4 7-3 1.6-3.9-7L4.6 20.5z" fill="#fff" stroke="#10142a" stroke-width="1.3" stroke-linejoin="round"/></svg>'
    document.body.append(arrow)
    Object.assign(window, {
      /** Where the pointer goes next. */
      aim: () => {
        const to = fly(px, px.host.scene, t, mem, (x: number, y: number) => px.host.gfx.toScreen(x, y), W, H, hand, WIDE)
        if (page) arrow.style.display = to && !warm ? '' : 'none'
        if (page && to) arrow.style.transform = `translate(${to.x}px,${to.y}px)`
        return to && { x: to.x, y: to.y, down: !!to.down }
      },
      /** One frame of the film: two of the game, and the page's own movements in step with it. */
      roll: (secs: number) => {
        const f = Math.max(0, Math.min(1, t / secs))
        const out = close[0] + (close[1] - close[0]) * f
        // Buttons in the corners of a scene stay out of the picture.
        px.host.free = { left: -80, top: 20 - out, right: W + 80, bottom: H - 20 + out }
        deal(++dealt)
        for (let i = 0; i < 2; i++) px.step(1 / 60)
        t += 1 / 30
        for (const a of document.getAnimations()) {
          if (!clocks.has(a)) a.pause()
          clocks.set(a, (clocks.get(a) ?? 0) + 1000 / 30)
          a.currentTime = clocks.get(a)!
        }
      },
      /** The film begins. */
      begin: () => { t = 0; warm = false; for (const k in mem) delete mem[k] },
    })
  }, { setup: c.setup, pilot: c.pilot, close: c.close ?? [0, 0], page: !!c.page })
  let down = false
  const frame = async () => {
    const to = await p.evaluate(() => (window as any).aim() as { x: number; y: number; down: boolean } | null)
    if (to) {
      await p.mouse.move(to.x, to.y)
      if (to.down !== down) await ((down = to.down) ? p.mouse.down() : p.mouse.up())
    }
    await p.evaluate(`roll(${c.secs})`)
  }
  const warm = Math.round((c.warm ?? 0) * 30)
  if (c.page) await p.evaluate(`aim(); for (let i = 0; i < ${warm}; i++) roll(1)`)
  else for (let i = 0; i < warm; i++) await frame()
  if (c.when) for (let i = 0; i < 1800 && !(await p.evaluate(c.when)); i++) await frame()
  await p.evaluate('begin()')
  const video = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=960:540:flags=lanczos', '-c:v', 'libx264', '-preset', 'fast', '-crf', '8', '-pix_fmt', 'yuv420p', file], { stdio: ['pipe', 'inherit', 'inherit'] })
  for (let i = 0; i < Math.round(c.secs * 30); i++) {
    await frame()
    video.stdin.write(await p.screenshot({ type: 'jpeg', quality: 96 }))
  }
  video.stdin.end()
  await new Promise((r) => video.on('close', r))
  await p.context().close()
  console.log(`demo: ${c.name}`)
}

async function demo() {
  const run = async (args: string[]) => {
    const code = await new Promise((r) => spawn(ffmpeg, ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' }).on('close', r))
    if (code) throw new Error(`ffmpeg stopped with ${code}`)
  }
  const dir = mkdtempSync(join(tmpdir(), 'parallax-'))
  const file = (c: Shot) => join(dir, `${c.name}.mp4`)
  const list = [...DEMO]
  await Promise.all(Array.from({ length: 3 }, async () => { for (let c; (c = list.shift()); ) await shoot(c, file(c)) }))
  await run([
    ...DEMO.flatMap((c) => ['-i', file(c)]),
    '-filter_complex', `${DEMO.map((_, i) => `[${i}:v]`).join('')}concat=n=${DEMO.length}[v]`, '-map', '[v]',
    '-r', '30', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', `${OUT}demo.mp4`,
  ])
  await run(['-i', `${OUT}demo.mp4`, '-frames:v', '1', '-q:v', '3', `${OUT}demo.jpg`])
  rmSync(dir, { recursive: true })
  console.log('demo')
}

const jobs: (() => Promise<void>)[] = CLIPS.filter((c) => on(c.name)).map((c) => () => record(c))
if (on('phones')) jobs.push(phones)
if (on('preview')) jobs.push(preview)
await Promise.all(Array.from({ length: 3 }, async () => { for (let j; (j = jobs.shift()); ) await j() }))
if (on('demo')) await demo()
await browser.close()
await server.close()
