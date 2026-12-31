import { CONSTELLATIONS, DARK_STARS, type ConDef } from '../data/constellations'
import { isSet, SKY, type Game } from '../core/game'
import { EMBLEMS, type Emblem } from '../data/emblems'
import { TWINS } from '../data/twins'
import type { Gfx, RGB } from '../gfx/gfx'
import type { Pointer } from '../scenes/scene'
import { clamp, ease, mix, near, Particles, scale, CLOUDS, SPACE, starColor, TAU } from '../scenes/fx'
import { strokes } from './outline'

const GOLD: RGB = [1, 0.8, 0.45]
const LINE: RGB = [0.5, 0.66, 1]
const NIGHT: RGB = [0.01, 0.012, 0.03]
/** How far out and in the map goes, in pixels per unit. */
const FAR = 3.2
const CLOSE = 160

export type Pick =
  | { kind: 'star'; con: string; i: number }
  /** The second star of a double. */
  | { kind: 'twin'; con: string; i: number }
  | { kind: 'gate' }
  | { kind: 'dark'; id: string }
  | { kind: 'con'; id: string }
  /** One option of a power: of a constellation, or with `set.` and a phase, of that whole phase. */
  | { kind: 'power'; id: string; k: number }
  /** Every star within reach. */
  | { kind: 'all' }
interface Point { x: number; y: number }
/** The point `k` of the way from one to another. */
const between = (p: Point, q: Point, k: number): Point => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k })
interface Node extends Point { pick: Pick }

/** A new power burning through a constellation, from the star where it was lit. */
interface Fuse {
  t: number
  /** Seconds until the spark arrives, and seconds to burn. */
  fly: number
  burn: number
  /** Where the spark flies from, if not from the constellation itself. */
  from: Point | null
  entry: Point
  /** How far along the lines each star is, and the furthest. */
  dist: number[]
  most: number
  old: Emblem | undefined
  color: RGB
}

/** The celestial map: every star the player has found, on one sheet of sky. */
export class SkyMap {
  x = 0
  y = 0
  /** Pixels per unit. */
  z = 26
  private vx = 0
  private vy = 0
  private goal: (Point & { z?: number }) | null = null
  private drag: { sx: number; sy: number; moved: number } | null = null
  picked: Pick | null = null
  /** Something on the map was tapped. */
  onTap: (p: Pick) => void = () => {}
  /** A pointer at the edge was tapped: there is this to do over there. */
  onMark: (p: Pick) => void = () => {}
  private bursts = new Particles(1100)
  private fuses = new Map<string, Fuse>()
  private flash = new Map<string, number>()
  private lit = new Map<string, number>()
  /** How brightly each constellation and gate is drawn. The rest steps back for what is selected. */
  private dim = new Map<string, number>()
  private first = true
  private g: Gfx | null = null
  /** Room taken by the list, at the side or the bottom. */
  inset = { left: 0, bottom: 0 }
  /** The star under the mouse. */
  hover: { pick: Pick; sx: number; sy: number } | null = null
  onHover: () => void = () => {}
  /** Pointers at the edge of the sheet, each towards a star that is ready. */
  private marks: (Point & { con: string })[] = []
  private ready: string[] = []
  private counted = -1

  constructor(private game: Game) {}

  /** The middle of the open sky, on screen. */
  private get mid() {
    const g = this.g
    return { x: ((g?.w ?? innerWidth) + this.inset.left) / 2, y: ((g?.h ?? innerHeight) - this.inset.bottom) / 2 }
  }
  /** One pixel, in units of the map. */
  private get px() {
    return 1 / this.z
  }
  private get room() {
    return innerWidth - this.inset.left
  }

  /** Where something is: one place, or all the places it takes up. */
  private places(p: Pick): Point[] {
    const g = this.game
    const stars = (ids: string[]) => ids.flatMap((id) => SKY[id].stars)
    if (p.kind === 'star') return [SKY[p.con].stars[p.i]]
    if (p.kind === 'twin') return [this.twin(p.con, p.i) ?? SKY[p.con].stars[p.i]]
    if (p.kind === 'dark') return [SKY[`dark.${p.id}`]]
    if (p.kind === 'con') return stars([p.id])
    if (p.kind === 'power') return isSet(p.id) ? [...stars(this.group(p.id)), SKY[hub(p.id)]] : stars([p.id])
    if (p.kind === 'all') return g.affordable().map((id) => SKY[id.split('.')[0]].stars[+id.split('.')[1]])
    const gate = p.kind === 'gate' && g.gate()
    return gate ? [SKY[gate.id]] : []
  }

  /** The constellations a power came from. */
  private group(id: string): string[] {
    if (!isSet(id)) return [id]
    return CONSTELLATIONS.filter((c) => !c.dream && c.phase === +id.slice(4) && this.game.complete(c.id)).map((c) => c.id)
  }

  /** The signs that constellations and gates carry: those of the powers in use. */
  private signs() {
    const out = new Map<string, Emblem>()
    for (const x of this.game.powers()) {
      const sign = EMBLEMS[x.id][x.side]
      if (sign) for (const id of isSet(x.id) ? [hub(x.id), ...this.group(x.id)] : [x.id]) out.set(id, sign)
    }
    return out
  }
  /** What the selection is about, if it is more than a star. */
  private get subject(): string[] | null {
    const p = this.picked
    return p?.kind === 'con' ? [p.id] : p?.kind !== 'power' ? null : isSet(p.id) ? [hub(p.id), ...this.group(p.id)] : [p.id]
  }
  private bright(id: string) {
    return this.dim.get(id) ?? 1
  }

  /** The second star of a double, how far the two have come apart (0 to 1), and how far each has `again`. From afar they are one. */
  private twin(con: string, i: number) {
    const t = TWINS[`${con}.${i}`]
    const apart = ease(clamp((this.z - 60) / 35))
    if (!t || !apart || this.game.starState(con, i) !== 'lit' || this.game.s.swallowed.includes(con)) return null
    const s = SKY[con].stars[i]
    const lag = t.lag ?? 0
    return { ...t, apart, again: t.pairs ? ease(clamp((this.z - 110) / 40)) : 0, x: s.x + (t.x + (this.x - s.x) * lag) * apart, y: s.y + (t.y + (this.y - s.y) * lag) * apart }
  }

  /** Everything that can be tapped right now. */
  private nodes(): Node[] {
    const g = this.game
    const out: Node[] = []
    for (const c of CONSTELLATIONS)
      SKY[c.id].stars.forEach((s, i) => {
        const st = g.starState(c.id, i)
        if (st === 'lit' || st === 'open') out.push({ pick: { kind: 'star', con: c.id, i }, x: s.x, y: s.y })
        const twin = this.twin(c.id, i)
        if (twin && twin.apart > 0.5) out.push({ pick: { kind: 'twin', con: c.id, i }, x: twin.x, y: twin.y })
      })
    const gate = g.gate()
    if (gate && g.s.phase > 1) out.push({ pick: { kind: 'gate' }, ...SKY[gate.id] })
    if (g.s.cycle > 1) for (const d of DARK_STARS) if (g.s.dark.includes(d.id) || g.darkOpen(d.id)) out.push({ pick: { kind: 'dark', id: d.id }, ...SKY[`dark.${d.id}`] })
    return out
  }

  open() {
    this.game.touch()
    if (this.first) this.frame()
    this.first = false
  }

  /** Forget what was selected and where the player was looking. */
  reset() {
    this.picked = null
    this.first = true
  }

  /** Look at everything within reach. */
  frame() {
    const g = this.game
    const pts: Point[] = []
    for (const c of CONSTELLATIONS) SKY[c.id].stars.forEach((s, i) => (g.free ? g.starState(c.id, i) && c.phase >= g.s.phase : g.starState(c.id, i) === 'open') && pts.push(s))
    const gate = g.gate()
    if (gate?.ready && g.s.phase > 1) pts.push(SKY[gate.id])
    if (!pts.length) for (const c of CONSTELLATIONS) if (g.rank(`${c.id}.0`)) pts.push(SKY[c.id])
    if (!pts.length) pts.push({ x: 0, y: 0 })
    const to = this.fit(pts, 12, 46)
    this.goal = to
    this.z = to.z * 0.8
    this.x = to.x
    this.y = to.y
  }

  /** A view that shows all of these. */
  private fit(pts: Point[], least: number, most: number) {
    const x0 = Math.min(...pts.map((p) => p.x))
    const x1 = Math.max(...pts.map((p) => p.x))
    const y0 = Math.min(...pts.map((p) => p.y))
    const y1 = Math.max(...pts.map((p) => p.y))
    const h = innerHeight - this.inset.bottom - Math.min(130, innerHeight * 0.2)
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: clamp(Math.min(this.room / (x1 - x0 + 6), h / (y1 - y0 + 5)), least, most) }
  }

  select(p: Pick | null, go = false) {
    this.picked = p
    if (p && go) {
      const at = this.places(p)
      if (at.length > 1) this.goal = this.fit(at, FAR, 40)
      else if (at.length) this.goal = { ...at[0], z: Math.max(this.z, 24) }
    }
  }

  /** The nearest star that way. */
  toward(dx: number, dy: number): Pick | null {
    const from = this.picked ? this.places(this.picked) : []
    // Out of a whole constellation, or with nothing selected, start from whatever is nearest.
    const at = from.length === 1 ? from[0] : { x: this.x, y: this.y }
    const lone = from.length === 1
    let best: Node | null = null
    let low = Infinity
    for (const n of this.nodes()) {
      const x = n.x - at.x
      const y = n.y - at.y
      const far = Math.hypot(x, y)
      if (far < 0.01) continue
      const along = x * dx + y * dy
      if (lone && along < far * 0.3) continue
      const cost = lone ? along + 2.2 * Math.abs(x * dy - y * dx) : far
      if (cost < low) {
        low = cost
        best = n
      }
    }
    return best?.pick ?? null
  }

  /** The next thing to do in a constellation. */
  private best(con: string): Pick {
    const g = this.game
    const all = SKY[con].stars.map((_, i) => i)
    const i = all.filter((i) => g.canBuy(`${con}.${i}`)).sort((a, b) => g.cost(`${con}.${a}`) - g.cost(`${con}.${b}`))[0] ?? all.find((i) => g.starState(con, i) === 'open') ?? 0
    return { kind: 'star', con, i }
  }

  litStar(id: string) {
    const [con, i] = id.split('.')
    const s = SKY[con]?.stars?.[+i]
    this.lit.set(id, 1)
    if (s) this.bursts.burst(s.x, s.y, 46, 5, 0.05, mix(starColor(s.bv), GOLD, 0.3), 1.6)
    else if (SKY[id]) this.bursts.burst(SKY[id].x, SKY[id].y, 70, 7, 0.07, GOLD, 2)
  }
  finish(con: string) {
    this.flash.set(con, 0)
    for (const s of SKY[con].stars) this.bursts.burst(s.x, s.y, 16, 2.6, 0.05, GOLD, 2.4)
  }

  /**
   * Change a power, and let its colour burn through every constellation it
   * belongs to, all at once. Returns how many seconds that takes.
   */
  fuse(id: string, change: () => void): number {
    const old = this.signs()
    change()
    const now = this.signs()
    const cons = this.group(id)
    if (this.game.s.settings.calm || !cons.length) return 0
    const set = isSet(id)
    const { px } = this
    const from = set ? SKY[hub(id)] : null
    const color = now.get(cons[0])?.color ?? GOLD
    const [fly, burn] = set ? [0.38, 1.25] : [0, 0.95]
    for (const con of cons) {
      const { stars, edges } = SKY[con]
      const entry = from ? nearest(stars, from) : stars[0]
      const dist = along(stars, edges, stars.indexOf(entry as (typeof stars)[number]))
      this.fuses.set(con, { t: 0, fly, burn, from, entry, dist, most: Math.max(...dist) || 1, old: old.get(con), color })
    }
    const at = from ?? this.fuses.get(cons[0])!.entry
    this.bursts.burst(at.x, at.y, set ? 90 : 40, 190 * px, 1.7 * px, mix(color, [1, 1, 1], 0.35), 0.9)
    this.shock = { ...at, t: 0, color }
    return fly + burn
  }
  private shock: (Point & { t: number; color: RGB }) | null = null

  private burnOn(dt: number) {
    const { px } = this
    if (this.shock && (this.shock.t += dt) > 0.8) this.shock = null
    for (const [con, f] of this.fuses) {
      const was = burnt(f)
      f.t += dt
      const now = burnt(f)
      f.dist.forEach((d, i) => {
        if (d < was || d >= now) return
        const s = SKY[con].stars[i]
        this.lit.set(`${con}.${i}`, 0.9)
        this.bursts.burst(s.x, s.y, 9, 70 * px, 1.3 * px, mix(f.color, [1, 1, 1], 0.3), 0.7)
      })
      if (f.t > f.fly + f.burn) this.fuses.delete(con)
    }
  }
  /** One line of a constellation while it burns: the old colour ahead, the new one behind, and sparks where they meet. */
  private burning(g: Gfx, f: Fuse, p: Point, q: Point, da: number, db: number, cut: number, old: RGB) {
    const { px } = this
    const L = Math.hypot(q.x - p.x, q.y - p.y) || 1
    const far = burnt(f)
    const a = clamp((far - da) / L)
    const b = 1 - clamp((far - db) / L)
    const line = (k0: number, k1: number, c: RGB, w: number, glow: number) => {
      k0 = Math.max(cut, k0)
      k1 = Math.min(1 - cut, k1)
      if (k1 <= k0) return
      const [m, n] = [between(p, q, k0), between(p, q, k1)]
      g.line(m.x, m.y, n.x, n.y, w * px, c, 0.9, glow * px, 0.6)
    }
    const hot = scale(f.color, 1.9)
    if (a >= b) return line(0, 1, hot, 1.8, 13)
    line(0, a, hot, 1.8, 13)
    line(a, b, old, 1.3, 7)
    line(b, 1, hot, 1.8, 13)
    for (const [k, on] of [[a, a > 0], [b, b < 1]] as const) {
      if (!on) continue
      const m = between(p, q, k)
      g.disc(m.x, m.y, 2.6 * px, [2, 1.9, 1.7], 1, 20 * px, 1)
      for (let i = 0; i < 2; i++) {
        const w = Math.random() * TAU
        const v = (20 + 70 * Math.random()) * px
        this.bursts.add(m.x, m.y, Math.cos(w) * v, Math.sin(w) * v, (0.7 + Math.random()) * px, mix(f.color, [1, 0.95, 0.8], Math.random()), 0.25 + 0.45 * Math.random())
      }
    }
  }

  update(dt: number) {
    this.bursts.update(dt)
    this.burnOn(dt)
    const about = this.subject
    for (const id of [...CONSTELLATIONS.map((c) => c.id), ...Object.keys(this.game.s.stars).filter((k) => k.startsWith('gate.')), 'dark']) this.dim.set(id, near(this.bright(id), !about || about.includes(id) ? 1 : 0.14, 6, dt))
    for (const [k, v] of this.flash) v > 5 ? this.flash.delete(k) : this.flash.set(k, v + dt)
    for (const [k, v] of this.lit) v < 0.01 ? this.lit.delete(k) : this.lit.set(k, near(v, 0, 2, dt))
    if (this.goal && !this.drag) {
      this.x = near(this.x, this.goal.x, 4, dt)
      this.y = near(this.y, this.goal.y, 4, dt)
      if (this.goal.z) this.z = near(this.z, this.goal.z, 4, dt)
      if (Math.hypot(this.x - this.goal.x, this.y - this.goal.y) * this.z < 0.5 && Math.abs((this.goal.z ?? this.z) / this.z - 1) < 0.005) this.goal = null
    } else if (!this.drag) {
      this.x += this.vx * dt
      this.y += this.vy * dt
      this.vx = near(this.vx, 0, 4, dt)
      this.vy = near(this.vy, 0, 4, dt)
    }
    this.x = clamp(this.x, -170, 170)
    this.y = clamp(this.y, -150, 150)
  }

  draw(g: Gfx) {
    this.g = g
    const { game, mid } = this
    g.look(this.x * 0.25, this.y * 0.25, this.z, mid.x, mid.y)
    const shown = clamp((game.starCount + game.s.phase * 4) / 60, 0.05, 1)
    g.shade(SPACE, [[0.13, 0.16, 0.42, 0.75 * shown], [0.25 + shown]], [CLOUDS])
    g.look(this.x, this.y, this.z, mid.x, mid.y)
    g.bloom = 0.65
    const signs = this.signs()
    this.threads(g)
    const about = this.subject
    for (const c of CONSTELLATIONS) this.figure(g, c, signs.get(c.id), !!about?.includes(c.id))
    this.gates(g, signs)
    this.darkStars(g)
    g.alpha = 1
    if (this.shock) {
      const { px } = this
      const k = this.shock.t / 0.8
      g.ring(this.shock.x, this.shock.y, (8 + 130 * ease(k)) * px, (3 * (1 - k) + 0.3) * px, this.shock.color, 1 - k, 14 * px, 0.6)
    }
    this.bursts.draw(g)
    this.edge(g)
  }

  private inView(g: Gfx, { x, y }: Point, r: number) {
    const { mid } = this
    return Math.abs(x - this.x) < Math.max(mid.x, g.w - mid.x) / this.z + r && Math.abs(y - this.y) < Math.max(mid.y, g.h - mid.y) / this.z + r
  }

  /** Threads of dark matter between constellations that are tied together. */
  private threads(g: Gfx) {
    const { px } = this
    g.alpha = this.bright('dark')
    for (const [a, b] of this.game.s.filaments) {
      const p = SKY[a]
      const q = SKY[b]
      /** A point along the thread, which bows to one side. */
      const on = (k: number) => {
        const m = between(p, q, k)
        const bow = Math.sin(k * Math.PI) * 0.8
        return { x: m.x - (q.y - p.y) * 0.04 * bow, y: m.y + (q.x - p.x) * 0.04 * bow }
      }
      for (let i = 0; i < 24; i++) {
        const k = i / 24
        const [m, n] = [on(k), on((i + 1) / 24)]
        const pulse = 0.35 + 0.4 * Math.max(0, Math.sin(g.t * 1.2 - k * 9))
        g.strip(m.x, m.y, n.x, n.y, 1.1 * px, [0.75, 0.4, 1], pulse, 8 * px, 0.4)
      }
    }
  }

  /** A constellation: its lines, its stars, and the sign of its power behind them. */
  private figure(g: Gfx, c: ConDef, emblem: Emblem | undefined, shining: boolean) {
    const { game, px } = this
    const { s } = game
    const sky = SKY[c.id]
    if (!this.inView(g, sky, sky.r + 6)) return
    const states = sky.stars.map((_, i) => game.starState(c.id, i))
    if (!states.some(Boolean)) return
    const gone = s.swallowed.includes(c.id)
    const whole = game.finished.includes(c.id)
    const up = s.ascendant.includes(c.id)
    const flash = this.flash.get(c.id)
    const sign = whole ? emblem : undefined
    const tone: RGB = gone ? [0.12, 0.12, 0.16] : sign ? sign.color : up ? [1, 0.6, 0.9] : c.dream ? [0.72, 0.52, 1] : whole ? GOLD : LINE
    g.alpha = this.bright(c.id)
    // Its own star power stands behind the figure, as in an old star atlas.
    const fuse = whole ? this.fuses.get(c.id) : undefined
    if (c.dream || c.phase >= s.phase) {
      const k = fuse ? clamp(burnt(fuse) / fuse.most) : 1
      for (const [e, a] of [[fuse?.old, 1 - k], [sign, k]] as const) if (e && a > 0) this.emblem(g, e, sky.x, sky.y, clamp(sky.r * 0.62, 2.2, 6), a * (shining ? 0.62 : 0.2), 1.5 * px)
    }
    if (fuse?.from && fuse.t < fuse.fly) {
      // A spark on its way from the hub.
      const k = (fuse.t / fuse.fly) ** 1.6
      const [m, n] = [between(fuse.from, fuse.entry, Math.max(0, k - 0.22)), between(fuse.from, fuse.entry, k)]
      g.strip(m.x, m.y, n.x, n.y, 2 * px, scale(fuse.color, 1.8), 0.9, 12 * px, 0.8)
      g.disc(n.x, n.y, 2.8 * px, [2, 1.9, 1.7], 1, 22 * px, 1)
    }

    // The bridge from wherever this one grew.
    const from = c.from.includes('.') ? SKY[c.from] : nearest(SKY[c.from].stars, sky.stars[0])
    if (states[0] && !gone) this.dashes(g, from.x, from.y, sky.stars[0].x, sky.stars[0].y, states[0] === 'lit' ? 0.3 : 0.13)

    const twins = sky.stars.map((_, i) => this.twin(c.id, i))
    /** Where a line ends, how far short of there it stops, and how long it takes to fade. Lines lead to a double, not to one of its stars. */
    const end = (i: number) => {
      const { x, y } = sky.stars[i]
      const t = twins[i] && TWINS[`${c.id}.${i}`]
      const k = twins[i]?.apart ?? 0
      return t ? { x: x + (t.x / 2) * k, y: y + (t.y / 2) * k, gap: 7 * px + (Math.hypot(t.x, t.y) / 2 + 12 * px) * k, fade: 150 * px * k } : { x, y, gap: 7 * px, fade: 0 }
    }
    sky.edges.forEach(([a, b], k) => {
      const p = end(a)
      const q = end(b)
      const both = states[a] === 'lit' && states[b] === 'lit'
      if (!both) {
        if (states[a] && states[b] && (states[a] === 'lit' || states[b] === 'lit')) this.dashes(g, p.x, p.y, q.x, q.y, 0.22)
        return
      }
      const wave = flash === undefined ? (shining ? 0.55 + 0.15 * Math.sin(g.t * 2) : 0) : Math.exp(-((flash * 6 - k * 0.6) ** 2) * 0.4) * 2 + Math.max(0, 1 - flash / 5)
      const d = Math.hypot(q.x - p.x, q.y - p.y) || 1
      const [cut, cut2] = [Math.min(0.3, p.gap / d), Math.min(0.3, q.gap / d)]
      if (fuse) return this.burning(g, fuse, p, q, fuse.dist[a], fuse.dist[b], Math.max(cut, cut2), fuse.old?.color ?? GOLD)
      const [w, color, alpha, glow] = [(whole ? 1.3 : 0.8) * px, scale(tone, 1 + wave), gone ? 0.35 : whole ? 0.85 : 0.5, (whole ? 11 : 5) * clamp(this.z / 18, 0.25, 1) * px] as const
      const n = p.fade || q.fade ? 24 : 1
      for (let j = 0; j < n; j++) {
        const [k0, k1] = [j, j + 1].map((v) => cut + (1 - cut - cut2) * (v / n))
        const [m, o] = [between(p, q, k0), between(p, q, k1)]
        if (n === 1) g.line(m.x, m.y, o.x, o.y, w, color, alpha, glow, 0.35 + wave)
        else {
          const mid = ((k0 + k1) / 2) * d
          const a = alpha * ease(clamp((mid - p.gap) / (p.fade || 1e-6))) * ease(clamp((d - mid - q.gap) / (q.fade || 1e-6)))
          // Glows would add up where the pieces meet.
          g.strip(m.x, m.y, o.x, o.y, w, color, a, glow, (0.35 + wave) * (1 - clamp(Math.max(p.fade, q.fade) / (150 * px))))
        }
      }
    })

    sky.stars.forEach((st, i) => {
      const state = states[i]
      if (!state) return
      const id = `${c.id}.${i}`
      const sel = this.picked?.kind === 'star' && this.picked.con === c.id && this.picked.i === i
      const tw = 0.85 + 0.15 * Math.sin(g.t * (0.7 + (i % 5) * 0.23) + i * 2.1 + sky.x)
      if (state === 'near') return g.disc(st.x, st.y, 1.1 * px, LINE, 0.35 * tw)
      const size = clamp(5.2 - st.mag * 0.72, 2, 5.6) * clamp(this.z / 24, 0.55, 1.35) * px
      /** More space inside the ring around a selected star that has become two. */
      let room = 0
      if (state === 'lit') {
        const rank = game.rank(id)
        const own = fuse && burnt(fuse) < fuse.dist[i] ? fuse.old : sign
        const twin = twins[i]
        const apart = twin?.apart ?? 0
        // Up close, a double shows its own colours.
        const col = own ? mix(starColor(st.bv), own.color, 0.4 * (1 - apart)) : starColor(st.bv)
        const pop = this.lit.get(id) ?? 0
        if (gone) return g.disc(st.x, st.y, size * 0.45, [0.25, 0.25, 0.32], 0.8)
        room = 0.09 * (twin?.again ?? 0)
        const r = size * (0.85 + 0.12 * rank + pop)
        if (twin) {
          this.double(g, st, twin, r, scale(col, 1.6 + pop * 2), tw)
          if (this.picked?.kind === 'twin' && this.picked.con === c.id && this.picked.i === i) this.select_(g, twin.x, twin.y, size + 11 * px + room)
        } else g.disc(st.x, st.y, r, scale(col, 1.6 + pop * 2), tw, size * 6 * clamp(this.z / 20, 0.3, 1), 0.65)
        if (!twin && (size / px > 3.4 || rank > 1)) for (const a of [0, Math.PI / 2]) g.line(st.x - Math.cos(a) * size * 2.6, st.y - Math.sin(a) * size * 2.6, st.x + Math.cos(a) * size * 2.6, st.y + Math.sin(a) * size * 2.6, 0.35 * px, col, 0.5 * tw)
        if (s.reflected.includes(id)) g.ring(st.x, st.y, size * 2.2, 0.6 * px, [0.75, 0.6, 1], 0.8, 5 * px)
        if (!game.maxed(id) && s.phase >= c.phase && this.z > 16) {
          const can = game.canBuy(id)
          g.ring(st.x, st.y, size + 5 * px, 0.6 * px, can ? GOLD : LINE, can ? 0.7 : 0.2, can ? 5 * px : 0)
        }
      } else {
        const can = game.canBuy(id)
        const pulse = can ? 0.7 + 0.3 * Math.sin(g.t * 2.6 + i) : 0.5
        g.disc(st.x, st.y, size * 0.55, can ? GOLD : LINE, can ? 1 : 0.55, can ? 14 * px : 6 * px, 0.4)
        g.ring(st.x, st.y, size + (can ? 4 + 1.5 * pulse : 3) * px, 0.7 * px, can ? GOLD : LINE, can ? 0.9 * pulse : 0.32, can ? 6 * px : 0)
      }
      if (sel) this.select_(g, st.x, st.y, size + 11 * px + room)
    })
    if ((whole || gone) && this.z > 6) {
      const low = Math.max(...sky.stars.map((q) => q.y))
      const k = flash === undefined ? 0 : ease(clamp(flash)) * clamp(5 - flash)
      g.text(sky.name, sky.x, low + 24 * px, 13 + 9 * k, gone ? [0.3, 0.3, 0.38] : up ? [1, 0.6, 0.9] : mix(tone, [1, 1, 1], 0.3), gone ? 0.5 : 0.6 + 0.4 * k)
    }
  }

  /** Where one kind of life becomes another. */
  private gates(g: Gfx, signs: Map<string, Emblem>) {
    const { px } = this
    const { s } = this.game
    const opened = this.game.gate()
    const gates = Object.keys(s.stars).filter((k) => k.startsWith('gate.'))
    for (const id of [...gates, ...(opened && s.phase > 1 ? [opened.id] : [])]) {
      const p = SKY[id]
      if (!p || !this.inView(g, p, 4)) continue
      const past = !!s.stars[id]
      const ready = !past && opened!.ready
      const can = ready && s.energy >= opened!.cost
      const sign = signs.get(id)
      g.alpha = this.bright(id)
      const c: RGB = sign ? sign.color : past ? [0.7, 0.8, 1] : can ? GOLD : [0.55, 0.6, 0.85]
      const r = 7 * px * clamp(this.z / 24, 0.7, 1.4)
      if (sign) {
        const big = r * 2.5
        g.disc(p.x, p.y, big, mix(NIGHT, c, 0.13), 1, 0, 0, 1)
        g.ring(p.x, p.y, big, 0.9 * px, c, 0.95, 12 * px, 0.6)
        this.emblem(g, sign, p.x, p.y, big * 0.74, 1, 1.05 * px * clamp(this.z / 24, 0.6, 1.4))
      } else if (past) {
        g.disc(p.x, p.y, r * 0.6, scale(c, 1.4), 1, r * 5, 0.5)
        g.ring(p.x, p.y, r * 1.7, 0.6 * px, c, 0.35)
      } else {
        for (let i = 0; i < 3; i++) g.arc(p.x, p.y, r * (1.6 + i * 0.7), 0.8 * px, g.t * (0.3 + i * 0.13) * (i % 2 ? -1 : 1), TAU * (ready ? 0.7 : 0.25), c, ready ? 0.8 : 0.35, can ? 8 * px : 0)
        g.poly(p.x, p.y, r, 4, g.t * 0.2, scale(c, can ? 1.6 : 0.8), 0.9, 0, 14 * px, can ? 0.7 : 0.25)
      }
      if (this.picked?.kind === 'gate' && !past) this.select_(g, p.x, p.y, r * 4)
    }
  }

  private darkStars(g: Gfx) {
    const { px } = this
    const { s } = this.game
    if (s.cycle < 2) return
    g.alpha = this.bright('dark')
    for (const d of DARK_STARS) {
      const own = s.dark.includes(d.id)
      const open = this.game.darkOpen(d.id)
      const p = SKY[`dark.${d.id}`]
      if ((!own && !open) || !this.inView(g, p, 5)) continue
      const r = 11 * px * clamp(this.z / 24, 0.8, 1.4)
      const can = open && s.echoes >= d.cost
      g.disc(p.x, p.y, r, [0, 0, 0], 1, 0, 0, 1)
      g.ring(p.x, p.y, r, 0.9 * px, own ? [0.85, 0.6, 1] : can ? GOLD : [0.5, 0.4, 0.75], own ? 1 : 0.5 + 0.4 * Math.sin(g.t * 2), 16 * px, own ? 0.7 : 0.4)
      for (let i = 0; i < 3; i++) g.arc(p.x, p.y, r * (1.35 + i * 0.22), 0.5 * px, -g.t * (0.5 - i * 0.12) + i * 2, 1.6, [0.7, 0.5, 1], 0.5)
      g.text(d.name, p.x, p.y + r + 16 * px, 13, [0.8, 0.68, 1], 0.9)
      if (this.picked?.kind === 'dark' && this.picked.id === d.id) this.select_(g, p.x, p.y, r * 1.9)
    }
  }

  /** Point to stars that are ready but out of view. */
  private edge(g: Gfx) {
    const { px } = this
    if (g.t - this.counted > 0.4 || g.t < this.counted) {
      this.counted = g.t
      this.ready = this.game.affordable()
    }
    const mid = this.mid
    const x0 = this.inset.left + 26
    const x1 = g.w - 26
    const y0 = 92
    const y1 = g.h - this.inset.bottom - 96
    const near = new Map<string, Point & { d: number }>()
    const seen = new Set<string>()
    for (const id of this.ready) {
      const [con, i] = id.split('.')
      const p = g.toScreen(SKY[con].stars[+i].x, SKY[con].stars[+i].y)
      if (p.x > x0 - 20 && p.x < x1 + 20 && p.y > y0 - 30 && p.y < y1 + 60) {
        seen.add(con)
        continue
      }
      const d = Math.hypot(p.x - mid.x, p.y - mid.y)
      if (d < (near.get(con)?.d ?? Infinity)) near.set(con, { ...p, d })
    }
    this.marks = []
    for (const [con, p] of near) {
      if (seen.has(con)) continue
      const a = Math.atan2(p.y - mid.y, p.x - mid.x)
      const k = Math.min((Math.cos(a) > 0 ? x1 - mid.x : mid.x - x0) / Math.max(1e-3, Math.abs(Math.cos(a))), (Math.sin(a) > 0 ? y1 - mid.y : mid.y - y0) / Math.max(1e-3, Math.abs(Math.sin(a))))
      const m = { x: mid.x + Math.cos(a) * k, y: mid.y + Math.sin(a) * k, con }
      if (this.marks.some((o) => Math.hypot(o.x - m.x, o.y - m.y) < 26)) continue
      this.marks.push(m)
      const x = this.x + (m.x - mid.x) * px
      const y = this.y + (m.y - mid.y) * px
      const beat = 0.75 + 0.25 * Math.sin(g.t * 2.6)
      g.poly(x, y, 8 * px, 3, a, GOLD, 0.95 * beat, 0, 12 * px, 0.5)
    }
  }

  /** A star that has come apart into two, and those perhaps into two again. */
  private double(g: Gfx, star: Point, twin: NonNullable<ReturnType<SkyMap['twin']>>, r: number, c: RGB, a: number) {
    const { px } = this
    const { again } = twin
    const big = 1 + 0.5 * twin.apart
    const one = (p: Point, r: number, c: RGB, way: Point = { x: 0, y: 0 }) => {
      for (const e of again ? [-0.5, 0.5] : [0]) g.disc(p.x + way.x * e * again, p.y + way.y * e * again, r * (1 - 0.2 * again), c, a, r * 6, 0.65)
    }
    // Quick to swell and slow to fade.
    const u = twin.pulse && !this.game.s.settings.calm ? (g.t / twin.pulse) % 1 : 0.64
    const beat = u < 0.28 ? ease(u / 0.28) : 1 - ease((u - 0.28) / 0.72)
    one(star, r * big * (1 + (beat - 0.5) * 0.7 * twin.apart), c, twin.pairs?.[0])
    one(twin, clamp(5.2 - twin.mag * 0.72, 1.6, 5.6) * 1.2 * px * big * twin.apart, scale(starColor(twin.bv), 1.6), twin.pairs?.[1])
  }
  private emblem(g: Gfx, { icon, color }: Emblem, x: number, y: number, r: number, a: number, w: number) {
    for (const [x0, y0, x1, y1] of strokes(icon)) g.line(x + x0 * r, y + y0 * r, x + x1 * r, y + y1 * r, w, color, a, w * 6, 0.4)
  }
  private select_(g: Gfx, x: number, y: number, r: number) {
    const { px } = this
    for (let i = 0; i < 4; i++) g.arc(x, y, r, 0.9 * px, g.t * 0.5 + (i * TAU) / 4, 0.7, [1, 1, 1], 0.9, 4 * px)
  }
  private dashes(g: Gfx, x0: number, y0: number, x1: number, y1: number, a: number) {
    const { px } = this
    const L = Math.hypot(x1 - x0, y1 - y0) * this.z
    const n = Math.min(60, Math.floor(L / 9))
    for (let i = 1; i < n; i++) g.disc(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, 0.8 * px, LINE, a)
  }

  zoom(k: number, sx: number, sy: number) {
    const g = this.g
    if (!g) return
    this.goal = null
    const z = clamp(this.z * k, FAR, CLOSE)
    const mx = sx - this.mid.x
    const my = sy - this.mid.y
    this.x += mx / this.z - mx / z
    this.y += my / this.z - my / z
    this.z = z
  }
  /** Closer or further, about the middle. */
  nearer(k: number) {
    this.goal = { x: this.goal?.x ?? this.x, y: this.goal?.y ?? this.y, z: clamp((this.goal?.z ?? this.z) * k, FAR, CLOSE) }
  }
  wheel(d: number, x: number, y: number) {
    this.zoom(Math.exp(-clamp(d, -120, 120) * 0.0022), x, y)
  }
  pinch(k: number, x: number, y: number) {
    this.zoom(k, x, y)
    if (this.drag) this.drag.moved = 99
  }

  /** Whatever can be tapped at this place on screen. */
  private at(sx: number, sy: number, reach: number): Pick | null {
    let best: Node | null = null
    const sets = this.game.powers().filter((x) => isSet(x.id)).map((x): Node => ({ pick: { kind: 'power', id: x.id, k: Math.max(0, x.side) }, ...SKY[hub(x.id)] }))
    for (const n of this.g ? [...this.nodes(), ...sets] : []) {
      const q = this.g!.toScreen(n.x, n.y)
      const d = Math.hypot(q.x - sx, q.y - sy)
      if (d < reach) {
        reach = d
        best = n
      }
    }
    return best?.pick ?? null
  }

  pointer(p: Pointer) {
    if (p.type === 'move' && !this.drag && !p.touch) {
      const pick = this.at(p.sx, p.sy, 18)
      if (pick || this.hover) {
        this.hover = pick && { pick, sx: p.sx, sy: p.sy }
        this.onHover()
      }
    } else if (this.hover) {
      this.hover = null
      this.onHover()
    }
    if (p.type === 'down') {
      this.drag = { sx: p.sx, sy: p.sy, moved: 0 }
      this.goal = null
      this.vx = this.vy = 0
    } else if (p.type === 'move' && this.drag) {
      const dx = p.sx - this.drag.sx
      const dy = p.sy - this.drag.sy
      this.drag.sx = p.sx
      this.drag.sy = p.sy
      this.drag.moved += Math.hypot(dx, dy)
      if (this.drag.moved < 6) return
      this.x -= dx / this.z
      this.y -= dy / this.z
      this.vx = near(this.vx, (-dx / this.z) * 60, 0.35, 1)
      this.vy = near(this.vy, (-dy / this.z) * 60, 0.35, 1)
    } else if (p.type === 'up' || p.type === 'cancel') {
      const tap = this.drag && this.drag.moved < (p.touch ? 12 : 6)
      this.drag = null
      if (!tap || p.type === 'cancel' || !this.g) return
      const pick = this.at(p.sx, p.sy, p.touch ? 34 : 24)
      const mark = this.marks.find((m) => Math.hypot(m.x - p.sx, m.y - p.sy) < 26)
      if (pick) this.onTap(pick)
      else if (mark) this.onMark(this.best(mark.con))
    }
  }
}

/** The gate that a phase's constellations branch from. It carries the sign of that phase's power. */
const hub = (set: string) => `gate.${+set.slice(4) - 1}`

/** How far a fuse has burnt, in units of the sky. */
const burnt = (f: Fuse) => (f.t < f.fly ? -1 : ((f.t - f.fly) / f.burn) * f.most)

/** How far each star is from one of them, along the lines. */
function along(stars: Point[], edges: [number, number][], from: number): number[] {
  const far = (a: number, b: number) => Math.hypot(stars[a].x - stars[b].x, stars[a].y - stars[b].y)
  // A figure in several pieces burns in all of them.
  const dist = stars.map((_, i) => (i === from || !edges.some((e) => e.includes(i)) ? far(from, i) : Infinity))
  const settle = () => {
    for (let go = true; go; ) {
      go = false
      for (const [a, b] of edges)
        for (const [p, q] of [[a, b], [b, a]])
          if (dist[p] + far(a, b) < dist[q] - 1e-9) {
            dist[q] = dist[p] + far(a, b)
            go = true
          }
    }
  }
  for (settle(); dist.includes(Infinity); settle()) {
    const next = dist.flatMap((d, i) => (d === Infinity ? [i] : [])).reduce((a, b) => (far(from, a) < far(from, b) ? a : b))
    dist[next] = far(from, next)
  }
  return dist
}

function nearest(list: Point[], to: Point) {
  return list.reduce((a, b) => (Math.hypot(b.x - to.x, b.y - to.y) < Math.hypot(a.x - to.x, a.y - to.y) ? b : a))
}
