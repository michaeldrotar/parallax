import { CONS, type Star } from './stars'

export interface Due { id: string; f: number }

/** How long a star is saved for beside the others: something new costs more, a small help less. So there is always both to choose from. */
const EFFORT: Record<string, number> = { active: 0.6, 'r.shield': 0.5, 'a.drop': 0.5, 'n.brush': 0.5, 'g.breath': 0.5, pull: 0.5, spark: 0.5 }
const effort = ({ effects }: Star) => Math.max(...effects.map((e) => (!('stat' in e) ? 1.8 : e.op === '+' && Number.isInteger(e.v) ? 2 : EFFORT[e.stat] ?? 1)))

/** The order and moments (0 to 1) in which the reference player lights a phase's stars. */
export function schedule(phase: number): Due[] {
  const out: (Due & { work: number })[] = []
  // One constellation after another is finished, the small ones first, so that each star power has its time.
  const all = CONS.filter((c) => !c.dream && c.phase === phase).sort((a, b) => a.at + a.stars.length * 0.04 - b.at - b.stars.length * 0.04)
  for (const [k, c] of all.entries()) {
    const n = c.stars.length
    // The very first is finished soon, to show what one is worth.
    const last = c.id === 'Lyr' ? 0.3 : Math.max(c.at + 0.12, 0.4 + (0.57 * k) / Math.max(1, all.length - 1))
    for (const star of c.stars)
      for (let k = 0; k < star.ranks; k++)
        out.push({ id: star.id, f: c.at + (last - c.at) * Math.min(1, (star.i + k * Math.max(2, n * 0.18)) / Math.max(1, n - 1)), work: phase < 4 ? 1 : effort(star) })
  }
  out.sort((a, b) => a.f - b.f)
  // Spread evenly, a little quicker at the start of a phase, and much quicker at the start of the game.
  const sum = out.reduce((n, o) => n + o.work, 0) * (1 + 1.5 / out.length)
  let done = 0
  return out.map(({ id, work }) => ({ id, f: ((done += work) / sum) ** (phase === 2 ? 1.6 : 1.25) }))
}
