import { CONSTELLATIONS } from '../data/constellations'
import { parse } from './effects'

export interface Due { id: string; f: number }

/** How long a star is saved for beside the others: something new costs more, a small help less. So there is always both to choose from. */
const EFFORT: Record<string, number> = { active: 0.6, 'r.shield': 0.5, 'a.drop': 0.5, 'n.brush': 0.5, 'g.breath': 0.5, pull: 0.5, spark: 0.5 }
export function effort(fx: string): number {
  const { options } = parse(fx)
  return Math.max(...options[0].map((e) => (!('stat' in e) ? 1.8 : e.op === '+' && Number.isInteger(e.v) ? 2 : EFFORT[e.stat] ?? 1)))
}

/** The order and moments (0 to 1) in which the reference player lights a phase's stars. */
export function schedule(phase: number): Due[] {
  const out: Due[] = []
  // One constellation after another is finished, the small ones first, so that each star power has its time.
  const all = CONSTELLATIONS.filter((c) => !c.dream && c.phase === phase).sort((a, b) => a.at + a.fx.length * 0.04 - b.at - b.fx.length * 0.04)
  for (const [k, c] of all.entries()) {
    const n = c.fx.length
    // The very first is finished soon, to show what one is worth.
    const last = c.id === 'Lyr' ? 0.3 : Math.max(c.at + 0.12, 0.4 + (0.57 * k) / Math.max(1, all.length - 1))
    c.fx.forEach((fx, i) => {
      const r = parse(fx).ranks
      for (let k = 0; k < r; k++)
        out.push({ id: `${c.id}.${i}`, f: c.at + (last - c.at) * Math.min(1, (i + k * Math.max(2, n * 0.18)) / Math.max(1, n - 1)) })
    })
  }
  out.sort((a, b) => a.f - b.f)
  // Spread evenly, a little quicker at the start of a phase, and much quicker at the start of the game.
  const work = out.map((o) => (phase < 4 ? 1 : effort(CONSTELLATIONS.find((c) => c.id === o.id.split('.')[0])!.fx[+o.id.split('.')[1]])))
  const sum = work.reduce((a, b) => a + b, 0) * (1 + 1.5 / out.length)
  let done = 0
  return out.map((o, i) => ({ id: o.id, f: ((done += work[i]) / sum) ** (phase === 2 ? 1.6 : 1.25) }))
}
