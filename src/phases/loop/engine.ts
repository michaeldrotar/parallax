import { num } from '../../core/format'
import type { Game } from '../../core/game'
import { shelve, type Engine } from '../../core/types'
import type { FlagName } from '../../data/stats'

/**
 * The Loop: the rally as a ring of beats. Every time a ball reaches a paddle it
 * plays the next beat, and that beat pays. What sits on each beat changes what
 * the rest are worth.
 */
export type Beat = 'pulse' | 'quick' | 'split' | 'charge' | 'hush' | 'echo' | 'chord' | 'mirror' | 'prism'

export const BEATS: Record<Beat, { name: string; flag?: FlagName; color: [number, number, number] }> = {
  pulse: { name: 'Pulse', color: [0.35, 0.75, 1] },
  quick: { name: 'Quicken', color: [0.3, 1, 0.75] },
  split: { name: 'Split', flag: 'l.split', color: [0.7, 0.45, 1] },
  charge: { name: 'Charge', flag: 'l.charge', color: [1, 0.72, 0.2] },
  hush: { name: 'Hush', flag: 'l.hush', color: [0.35, 0.4, 0.65] },
  echo: { name: 'Echo', flag: 'l.echo', color: [0.5, 0.85, 0.9] },
  chord: { name: 'Chord', flag: 'l.chord', color: [1, 0.45, 0.55] },
  mirror: { name: 'Mirror', flag: 'l.mirror', color: [0.85, 0.9, 1] },
  prism: { name: 'Prism', flag: 'l.prism', color: [1, 0.55, 0.95] },
}
export const BEAT_IDS = Object.keys(BEATS) as Beat[]

export interface LoopState {
  ring: (Beat | null)[]
  level: Partial<Record<Beat, number>>
  tempo: number
  /** Beats that free play has no star for. */
  aside?: (Beat | null)[]
}

export const slots = (g: Game) => Math.min(16, Math.floor(g.stat('l.slots')))
/** Balls on the court. More join as time goes by. */
export const ballsInPlay = (g: Game) => Math.min(7, 1 + Math.round(g.stat('balls')) + Math.floor(g.free ? 4 * g.progress() : g.s.phaseTau / 40000))
export const known = (g: Game) => BEAT_IDS.filter((b) => !BEATS[b].flag || g.has(BEATS[b].flag!))

/** What a Pulse is worth, and each Chord. */
const PLAIN = 3
/** What a Quicken adds to each of the next few beats. */
const QUICK = 0.7
/** What the first Split adds to all that follow, and how much less each further one does. */
const SPLIT = 0.45
const CROWD = 0.7
/** What a Charge gains for each beat it waits, and how many it can. */
const CHARGE = 0.5
export const PATIENCE = 5
/** How much of a beat its Echo repeats. */
const ECHO = 0.65
const MIRROR = 1.5
const HUSH = 2.7
/** What each further Chord in a row adds to all of them. */
const CHORD = 0.6
const PRISM = 0.1
/** What a level adds to beats that pay, and to those that lift others. */
const PAY = 0.24
const LIFT = 0.1

/** How strong a kind of beat is: its level and its stars. */
const force = (g: Game, l: LoopState, b: Beat) => g.stat('l.pow') * (b === 'prism' ? 1 : g.stat(`l.${b}`)) * (1 + (b === 'quick' || b === 'split' ? LIFT : PAY) * (l.level[b] ?? 0))
/** What a Hush multiplies the next beat by. */
const silence = (g: Game, l: LoopState) => HUSH * (1 + 0.05 * (l.level.hush ?? 0)) * g.stat('l.hush')
/** How many beats a Quicken lifts. */
export const quickReach = (g: Game) => Math.floor(g.stat('l.reach'))
export const levelCost = (l: LoopState, b: Beat) => 60 * 1.85 ** (l.level[b] ?? 0)

/** What a loop is worth to the output. It grows slower than its beats, so that no one way to build it runs away from the rest. */
export const worth = (total: number) => total ** 0.55

/** Everything about the player's stars and levels that a walk round the loop needs. */
const rules = (g: Game, l: LoopState) => ({
  n: slots(g), reach: quickReach(g), twin: g.stat('l.twin'), last: g.stat('l.last'), kinds: g.stat('l.kinds'), mirror: MIRROR * g.stat('l.mirror'),
  pulse: PLAIN * force(g, l, 'pulse'), quick: QUICK * force(g, l, 'quick'), split: SPLIT * force(g, l, 'split'), charge: force(g, l, 'charge'),
  chord: PLAIN * force(g, l, 'chord'), hush: silence(g, l), echo: ECHO * (1 + 0.04 * (l.level.echo ?? 0)) * g.stat('l.echo'), prism: PRISM * force(g, l, 'prism'),
})

/** What has built up by the time a beat is reached. */
interface Built { quick: number; balls: number; since: number; splits: number }

/** What a beat plays: a Mirror plays the one opposite it. */
function real(ring: (Beat | null)[], n: number, i: number): Beat | null {
  const b = ring[i] ?? null
  if (b !== 'mirror') return b
  const o = ring[(i + (n >> 1)) % n] ?? null
  return o === 'mirror' ? null : o
}
/** How many Chords play in a row around this place, itself included. */
function row(ring: (Beat | null)[], n: number, i: number): number {
  let k = 1
  for (let j = (i + 1) % n; k < n && real(ring, n, j) === 'chord'; j = (j + 1) % n) k++
  for (let j = (i + n - 1) % n; k < n && real(ring, n, j) === 'chord'; j = (j + n - 1) % n) k++
  return k
}

/** Walk the loop once. Returns its total, and into `beats` and `built` go what each beat was worth and what had built up before it. */
function walk(x: ReturnType<typeof rules>, ring: (Beat | null)[], beats?: number[], built?: Built[]): number {
  const { n, twin } = x
  let total = 0
  let quick = 1
  /** What the Quickens stop lifting after each beat. */
  const over: number[] = []
  let balls = 1
  let splits = 0
  /** What the last beat that was not an Echo paid, and how many Echoes there have been since. */
  let source = 0
  let echoes = 0
  let since = 0
  let hush = 1
  let prisms = 0
  const seen = new Set<Beat>()
  for (let i = 0; i < n; i++) {
    built?.push({ quick, balls, since, splits })
    const own = ring[i] ?? null
    const b = real(ring, n, i)
    if (own) seen.add(own)
    let k = own === 'mirror' ? x.mirror : 1
    if (twin !== 1 && b && own !== 'mirror' && b !== 'echo' && b !== 'hush' && (real(ring, n, (i + n - 1) % n) === b || real(ring, n, (i + 1) % n) === b)) k *= twin
    const lifted = quick
    quick -= over[i] ?? 0
    let v = 1
    since++
    if (b === 'pulse') v = x.pulse * k
    else if (b === 'quick') {
      const by = x.quick * k
      quick += by
      over[i + x.reach] = (over[i + x.reach] ?? 0) + by
    } else if (b === 'echo') v = Math.max(1, (source * x.echo * k) / ++echoes)
    else if (b === 'split') balls += (x.split * k) / (1 + CROWD * splits++)
    else if (b === 'charge') {
      v = (1 + Math.min(since - 1, PATIENCE) * CHARGE) * x.charge * k
      since = 0
    } else if (b === 'chord') v = x.chord * (1 + CHORD * (row(ring, n, i) - 1)) * k
    else if (b === 'prism') prisms++
    if (b === 'hush') {
      v = 0
      hush = x.hush * k
    } else {
      if (b !== 'echo') v *= hush
      hush = 1
    }
    if (b !== 'echo') {
      source = v
      echoes = 0
    }
    v *= lifted * balls * (i === n - 1 ? x.last : 1)
    beats?.push(v)
    total += v
  }
  const p = (prisms ? 1 + x.prism * seen.size * Math.sqrt(prisms) : 1) * (1 + x.kinds * seen.size)
  if (beats) for (let i = 0; i < n; i++) beats[i] *= p
  return total * p
}

/** What each beat of a loop is worth, what had built up before it, and the total. */
export function play(g: Game, l: LoopState, ring: (Beat | null)[] = l.ring): { beats: number[]; built: Built[]; total: number } {
  const beats: number[] = []
  const built: Built[] = []
  const total = walk(rules(g, l), ring, beats, built)
  return { beats, built, total }
}

/** Why a beat is worth what it is in this very place. */
export function why(g: Game, l: LoopState, i: number, b: Beat): string {
  const n = slots(g)
  const ring = l.ring.slice(0, n)
  ring[i] = b
  const { beats, built } = play(g, l, ring)
  const at = built[i]
  const lv = force(g, l, b)
  const after = n - 1 - i
  const rest = (k: number, more: number) => `Boosts ${k === 1 ? 'the next beat' : `the next ${k} beats`} by ${Math.round(100 * more)}%.`
  const name = (j: number) => BEATS[ring[j] ?? 'pulse'].name
  const worth = `Worth ${num(beats[i])} here`
  const chords = row(ring, n, i)
  const across = (i + Math.floor(n / 2)) % n
  /** The last beat before this one that is not an Echo itself. */
  const before = ring.slice(0, i).findLastIndex((x) => x !== 'echo')
  switch (b) {
    case 'pulse': return `${worth}. Good anywhere.`
    case 'quick': return after ? rest(Math.min(after, quickReach(g)), (QUICK * lv) / at.quick) : 'Move it earlier to boost the beats that follow.'
    case 'split': return after ? `${rest(after, (SPLIT * lv) / (1 + CROWD * at.splits) / at.balls)}${at.splits ? ' Each Split adds less than the last.' : ''}` : 'Move it earlier to boost the beats that follow.'
    case 'charge': return at.since ? `Charged for ${Math.min(at.since, PATIENCE)} of ${PATIENCE} beats. ${worth}.` : `${worth}. Give it up to ${PATIENCE} beats to charge.`
    case 'hush': return after ? `Silent. Next beat · ${name(i + 1)} ×${silence(g, l).toFixed(1)}.` : 'Silent. No beat follows.'
    case 'echo': return before >= 0 && ring[before] !== 'hush' ? `Repeats ${name(before)}. ${worth}.` : 'No beat to repeat here.'
    case 'chord': return chords > 1 ? `${chords} Chords in a row. ${worth}.` : `No Chord beside it yet. ${worth}.`
    case 'mirror': return ring[across] === 'mirror' ? 'No beat to copy here.' : `Copies ${name(across)} opposite, but stronger. ${worth}.`
    case 'prism': return `Each kind of beat strengthens the loop. You have ${new Set(ring).size}.`
  }
}

/** Every beat plays something: a new one starts as a Pulse, and a new kind arrives as strong as the strongest. */
function tidy(g: Game, l: LoopState) {
  const n = slots(g)
  while (l.ring.length < n) l.ring.push('pulse')
  l.ring.forEach((b, i) => { if (!b) l.ring[i] = 'pulse' })
  const top = Math.max(0, ...Object.values(l.level))
  if (top) for (const b of known(g)) l.level[b] ??= top
}

export const loopEngine: Engine<LoopState> = {
  init: () => ({ ring: ['pulse', 'pulse', 'pulse'], level: {}, tempo: 0 }),
  tick(g, l, dt) {
    l.tempo += dt * loopEngine.material!.rate(g, l)
    tidy(g, l)
  },
  output(g, l) {
    return worth(walk(rules(g, l), l.ring) / 6) * g.stat('l.tempo') * (ballsInPlay(g) / 2)
  },
  bot(g, l) {
    // Level whatever is in use and cheapest, then try to improve one beat.
    const used = BEAT_IDS.filter((b) => l.ring.includes(b) && b !== 'mirror')
    for (let k = 0; k < 40; k++) {
      const b = used.sort((x, y) => levelCost(l, x) - levelCost(l, y))[0]
      if (!b || l.tempo < levelCost(l, b)) break
      l.tempo -= levelCost(l, b)
      l.level[b] = (l.level[b] ?? 0) + 1
    }
    tidy(g, l)
    const n = slots(g)
    const opts = known(g)
    const x = rules(g, l)
    let best = walk(x, l.ring)
    const better = (undo: () => void) => {
      const t = walk(x, l.ring)
      if (t > best * 1.0001) best = t
      else undo()
    }
    for (let i = 0; i < n; i++) {
      for (const b of opts) {
        const was = l.ring[i]
        if (was === b) continue
        l.ring[i] = b
        better(() => (l.ring[i] = was))
      }
      for (let j = 0; j < i; j++) {
        if (l.ring[i] === l.ring[j]) continue
        const swap = () => ([l.ring[i], l.ring[j]] = [l.ring[j], l.ring[i]])
        swap()
        better(swap)
      }
    }
  },
  free: (g, l) => shelve(l, l.ring, known(g), 'pulse'),
  material: {
    name: 'Tempo',
    amount: (l) => l.tempo,
    rate: (g, l) => (0.05 + 0.012 * Object.values(l.level).reduce((a, b) => a + b, 0)) * g.stat('local'),
  },
}
