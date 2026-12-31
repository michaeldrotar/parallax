/**
 * Sets every price in the game, by living through it.
 *
 * A reference player plays the real simulation: a casual bot at the paddle for
 * the first half hour, then the engines with each phase's own upkeep bot, plus
 * twenty minutes of play a day, and achievements. Stars are lit on a
 * schedule, and each is priced at what the player holds at that moment. So the
 * schedule below *is* the pacing, and the prices follow from it. Every life
 * gets its own list, because each brings new powers.
 *
 * Every life runs in a process of its own. Writes src/data/costs.gen.json. Run it after changing stars or engines.
 */
import { execFile } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CONSTELLATIONS, type ConDef } from '../src/data/constellations'
import { dreamBot, handBot, powerBot } from '../src/core/bots'
import { parse } from '../src/core/effects'
import { Game, PRICES, type Prices } from '../src/core/game'
import { schedule, type Due } from '../src/core/schedule'
import { fresh } from '../src/core/save'
import type { PhaseId } from '../src/core/types'
import { CourtBot, CourtSim } from '../src/phases/court/sim'

const MIN = 60
const DAY = 86400
/** When each phase ends, in real time from the start of the life. The first three leave a person time to look at the sky. */
const FIRST: Record<number, number> = { 1: 2.5 * MIN, 2: 8 * MIN, 3: 18 * MIN, 4: 3 * DAY, 5: 21 * DAY, 6: 90 * DAY, 7: 180 * DAY, 8: 270 * DAY, 9: 291 * DAY, 10: 365 * DAY }
const LATER = (k: number): Record<number, number> => ({ 1: 2 * MIN, 2: 6 * MIN, 3: 14 * MIN, 4: 1.5 * DAY * k, 5: 9 * DAY * k, 6: 32 * DAY * k, 7: 62 * DAY * k, 8: 90 * DAY * k, 9: 98 * DAY * k, 10: 120 * DAY * k })
const LIVES = [
  { end: FIRST, dark: [] as string[], echoes: 0 },
  { end: LATER(1), dark: ['memory', 'far', 'tides', 'ascend'], echoes: 9 },
  { end: LATER(0.75), dark: ['memory', 'far', 'tides', 'ascend', 'hours', 'companion', 'filaments', 'white'], echoes: 26 },
  { end: LATER(0.6), dark: ['memory', 'far', 'tides', 'ascend', 'hours', 'companion', 'filaments', 'white'], echoes: 61 },
  { end: LATER(0.5), dark: ['memory', 'far', 'tides', 'ascend', 'hours', 'companion', 'filaments', 'white'], echoes: 97 },
]
/** Minutes of play a day, and seconds of progress each second of it is worth. */
const PLAY = ((20 / 1440) * 20)

let seed = 7
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647)
const nice = (n: number) => {
  if (n < 10) return Math.max(1, Math.round(n))
  const e = 10 ** (Math.floor(Math.log10(n)) - 1)
  return +((Math.round(n / e) * e).toPrecision(2))
}

/** When a star that only a later life can see is due: a phase, and how far through it. */
const turnOf = (c: ConDef, i: number) => c.phase + ((i + 0.5) / c.fx.length) * (9.9 - c.phase)

PRICES.length = 0
function live(index: number): Prices {
  const life = LIVES[index]
  const END = life.end
  const prices: Prices = { cost: {}, gate: {}, base: {}, swallow: [], end: {} }
  PRICES[index] = prices
  const g = new Game(fresh(0))
  Object.assign(g.s, { cycle: index + 1, dark: [...life.dark], echoTotal: life.echoes })
  let clock = 0
  g.now = () => clock * 1000
  g.touch()
  const report: string[] = [`life ${index + 1}`]

  /** Light a star, setting its price to `share` of what is held. */
  const light = (id: string, share: number) => {
    const rank = g.rank(id)
    // The first star of all is within reach as soon as it can be seen.
    const price = id === 'Lyr.0' ? 1 : nice(g.s.energy * share)
    ;(prices.cost[id] ??= [])[rank] = price
    g.s.energy = Math.max(0, g.s.energy - price)
    g.s.stars[id] = rank + 1
    g.touch()
  }
  /** Set the price of the gate out of a phase, and pay it. */
  const toll = (p: number) => {
    prices.gate[p + 1] = nice(g.s.energy * 0.97)
    g.s.energy *= 0.03
  }
  const onward = (p: number) => {
    g.s.stars[`gate.${p}`] = 1
    g.s.phase = (p + 1) as PhaseId
    g.touch()
  }
  // Stars only a later life can see are threaded through the phases it has left.
  const dream: Record<number, Due[]> = {}
  for (const c of CONSTELLATIONS) {
    if (!c.dream || !life.dark.includes(c.dream)) continue
    c.fx.forEach((fx, i) => {
      const x = turnOf(c, i)
      const p = Math.floor(x)
      for (let r = 0; r < parse(fx).ranks; r++) (dream[p] ??= []).push({ id: `${c.id}.${i}`, f: Math.min(0.98, x - p) })
    })
  }
  const plan = (p: number): Due[] => [...schedule(p), ...(dream[p] ?? [])].sort((a, b) => a.f - b.f)
  const log = (p: number, extra: string) => report.push(`  ${String(p).padStart(2)} ends day ${(clock / DAY).toFixed(2).padStart(6)}  energy ${g.s.total.toExponential(1).padStart(8)}  rate ${g.rate().toExponential(1).padStart(8)}  ${extra}`)

  // The first three phases, by hand (later lives remember how).
  const sim = new CourtSim(g, rnd)
  const bot = new CourtBot(sim, 0, rnd, false)
  const hand = (until: number, due: Due[], t0: number) => {
    sim.phase = g.s.phase
    sim.auto = g.remembers
    let i = 0
    let hits = 0
    const dt = 1 / 60
    while (clock < until) {
      clock += dt
      if (!sim.auto) bot.update(dt)
      sim.update(dt)
      for (const e of sim.events) {
        if (e.type === 'hit') { hits += e.mine ? 1 : 0; if (e.e) g.hit(e.e, 7) }
        if (e.type === 'score' && e.e) g.hit(e.e, 7)
      }
      sim.events.length = 0
      while (i < due.length && clock >= t0 + due[i].f * (until - t0)) {
        light(due[i].id, i % 3 === 1 ? 0.7 : 0.94)
        i++
      }
    }
    return `${due.length} stars, ${hits} hits, best rally ${g.s.count.bestRally}`
  }
  const lyr = ['Lyr.0', 'Lyr.1']
  log(1, hand(END[1], [{ id: lyr[0], f: 0.42 }, { id: lyr[1], f: 0.8 }], 0))
  onward(1)
  for (const p of [2, 3] as const) {
    const what = hand(END[p], plan(p).filter((d) => !lyr.includes(d.id)), clock)
    toll(p)
    log(p, what)
    onward(p)
  }

  let prev = g.s.avg
  for (let p = 4 as PhaseId; p <= 10; p++) {
    const t0 = clock
    const T = END[p] - t0
    prices.base[p] = 1
    g.s.legacy = 0
    g.s.phaseTau = 0
    const { e, l } = g.engine()!
    g.touch()
    prices.base[p] = +((prev * 1.35) / g.rate()).toPrecision(4)
    g.s.legacy = prev * 0.1
    g.touch()
    handBot(g)
    let due = plan(p)
    powerBot(g)
    if (p === 10) {
      // Lighting the hole's own stars and giving up all the others, by turns.
      const food = CONSTELLATIONS.filter((c) => !c.dream)
      const rest = food.filter((c) => c.phase < 10).map((c, i, a) => ({ id: `!${c.id}`, f: 0.06 + (i / a.length) * 0.82 }))
      const own = food.filter((c) => c.phase === 10).map((c, i) => ({ id: `!${c.id}`, f: 0.91 + i * 0.022 }))
      due = [...due.map((d) => ({ id: d.id, f: d.f * 0.86 })), ...rest, ...own].sort((a, b) => a.f - b.f)
    }
    const steps = 2400
    let i = 0
    const outs: string[] = []
    for (let k = 0; k < steps; k++) {
      const real = T / steps
      clock += real
      if (k % 3 === 0) e.bot(g, l)
      if (k % 8 === 0) {
        g.touch()
        g.checkFirsts()
        dreamBot(g)
        powerBot(g, k % 600 === 0)
      }
      ;(g as any).advance(real * g.pace())
      g.playRate = 0
      g.reward(real * PLAY)
      if (g.s.dark.includes('hours')) {
        g.s.saved += real * 0.34 * g.stat('hours') * 0.9
        while (g.s.saved) g.spend(g.s.saved)
      }
      if (k % (steps / 6) === 0) outs.push(e.output(g, l).toPrecision(2))
      while (i < due.length && clock >= t0 + due[i].f * T) {
        const d = due[i]
        if (d.id[0] === '!') {
          prices.swallow.push(nice(g.s.energy * 0.9))
          if (!g.swallow(d.id.slice(1))) throw new Error(`could not swallow ${d.id}`)
        } else light(d.id, i % 3 === 1 ? 0.6 : 0.94)
        i++
      }
    }
    if (p < 10) toll(p)
    g.s.crossed = false
    g.touch()
    prev = g.rate()
    log(p, `${due.length} purchases, engine ×${outs.join(' ')} ×${e.output(g, l).toPrecision(2)}`)
    if (p < 10) onward(p)
  }
  // Dark stars lit earlier than expected still need prices.
  for (const c of CONSTELLATIONS) if (c.dream && !life.dark.includes(c.dream)) {
    c.fx.forEach((fx, i) => {
      const x = turnOf(c, i)
      const p = Math.floor(x)
      const like = schedule(p).find((d) => d.f >= x - p) ?? schedule(p).at(-1)!
      prices.cost[`${c.id}.${i}`] = Array.from({ length: parse(fx).ranks }, (_, r) => nice((prices.cost[like.id][0] ?? 1) * 1.2 * (r + 1)))
    })
  }
  for (const p in END) prices.end[p] = END[p]
  report.push(`  pace at the end ×${g.pace().toFixed(1)}, ${g.s.firsts.length} achievements, ${g.s.reflected.length} reflected, ${g.s.filaments.length} filaments, playing ×${g.stat('active').toFixed(2)}`)
  console.log(report.join('\n'))
  return prices
}

if (process.argv[2]) writeFileSync(process.argv[3], JSON.stringify(live(+process.argv[2])))
else {
  const all = await Promise.all(LIVES.map((_, i) => new Promise<Prices>((done, fail) => {
    const file = join(tmpdir(), `parallax-life-${process.pid}-${i}.json`)
    execFile(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), `${i}`, file], (error, said) => {
      if (error) return fail(error)
      console.log(said.trimEnd())
      done(JSON.parse(readFileSync(file, 'utf8')))
      rmSync(file)
    })
  })))
  writeFileSync(new URL('../src/data/costs.gen.json', import.meta.url), JSON.stringify(all))
}
