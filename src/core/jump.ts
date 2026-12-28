import { CONSTELLATIONS } from '../data/constellations'
import { powerBot } from './bots'
import { Game, PRICES } from './game'
import { fresh } from './save'
import { schedule } from './schedule'
import type { PhaseId } from './types'

const end = (p: number) => PRICES[0].end[p] ?? 0
/** Game seconds that a phase of the first life takes. */
export const span = (p: PhaseId) => (end(p) - end(p - 1)) * 1.28

/** Let the player's upkeep run the phase's engine for so many game seconds. */
export function live(g: Game, seconds: number) {
  const { e, l } = g.engine()!
  const n = 400
  for (let i = 0; i < n; i++) {
    g.s.phaseTau = (seconds * i) / n
    if (i % 200 === 150) powerBot(g, true)
    e.bot(g, l)
    e.tick(g, l, seconds / n)
  }
  g.s.phaseTau = seconds
}

/** Build the game as a typical player would have it, `f` (0 to 1) of the way through a phase. For previews. */
export function jump(phase: PhaseId, f: number, now = Date.now()): Game {
  const s = fresh(now)
  s.created = now - (end(phase - 1) + (end(phase) - end(phase - 1)) * f) * 1000
  s.phase = phase
  for (let p = 2; p <= phase; p++) {
    if (p > 2 || phase > 1) s.stars[`gate.${p - 1}`] = 1
    for (const d of schedule(p)) if (p < phase || d.f <= f) s.stars[d.id] = (s.stars[d.id] ?? 0) + 1
  }
  s.count = { hits: phase === 1 ? Math.floor(f * 10) : 200 * phase, bestRally: phase < 3 ? 40 : 600, motes: 300, still: 60, played: phase * 4000 }
  s.tally = { hits: s.count.hits, bestRally: s.count.bestRally, still: 60, ...(phase > 2 && { motes: 300, won: 12 }) }
  for (let p = 1; p < phase; p++) s.mastery[p as PhaseId] = 60000
  s.mastery[phase] = 60000 * f
  s.tau = end(phase - 1) * 1.28
  s.log = []
  const g = new Game(s)
  if (phase >= 4) {
    s.legacy = 0
    live(g, span(phase) * Math.max(0.002, f))
    s.tau += s.phaseTau
    if (phase === 10) {
      const food = CONSTELLATIONS.filter((c) => !c.dream && c.phase < 10).map((c) => c.id)
      for (const id of food.slice(0, Math.floor(food.length * Math.max(0, (f - 0.06) / 0.86)))) {
        s.energy = 1e299
        g.swallow(id)
      }
    }
    g.touch()
    g.see()
    s.energy = g.rate() * 7200
  } else {
    // Enough for the next star, or for the gate once every star is lit.
    const next = Math.min(...g.goals().map((x) => x.cost))
    s.energy = phase === 1 ? 3 : next
    s.avg = phase === 1 ? 0.2 : next / 30
  }
  s.total = s.energy * 12
  s.allTime = s.total
  g.touch()
  for (let i = 0; i < 3; i++) g.checkFirsts()
  return g
}
