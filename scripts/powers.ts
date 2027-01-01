/**
 * Checks that the powers are a puzzle whose answer moves.
 *   npm run powers -- 5
 * At several moments of a phase, finds the set of powers that pays best with
 * everything else tended, then shows how far each other option falls behind.
 * An option that is always best, or never close, is no choice.
 */
import { describe } from '../src/core/effects'
import { worth } from '../src/core/bots'
import { type Game, PRICES } from '../src/core/game'
import { CON } from '../src/core/stars'
import { jump } from '../src/core/jump'
import type { PhaseId } from '../src/core/types'

const p = +(process.argv[2] ?? 5) as PhaseId
const T = (PRICES[0].end[p] - PRICES[0].end[p - 1]) * 1.28

/** What this set is worth from here on: now, and after a tenth of the phase, with the engine rebuilt around it. */
function live(g: Game): number {
  const { e, l } = g.engine()!
  const was = structuredClone(l)
  const tend = () => { for (let i = 0; i < 4; i++) e.bot(g, l) }
  g.touch()
  tend()
  let sum = worth(g)
  for (let i = 0; i < 30; i++) { e.tick(g, l, T / 300); tend() }
  g.touch()
  sum = (sum + worth(g)) / 2
  g.s.local[p] = was
  return sum
}

const moments = [0.02, 0.3, 0.6, 0.95]
const table = new Map<string, string[]>()
for (const [m, f] of moments.entries()) {
  const g = jump(p, f, 0)
  let top = live(g)
  const cost = new Map<string, number>()
  // Two rounds, because one choice can change another.
  for (let round = 0; round < 2; round++)
    for (const { id, side, options } of g.powers()) {
      const v = options.map((_, k) => {
        if (k === side) return top
        g.s.choice[id] = k
        return live(g)
      })
      const best = v.indexOf(Math.max(...v))
      top = v[best]
      g.s.choice[id] = best
      g.touch()
      v.forEach((x, k) => cost.set(`${id}/${k}`, x - top))
    }
  for (const { id, options, strength } of g.powers())
    options.forEach((o, k) => {
      const key = `${id}/${k}`
      const name = id.startsWith('set.') ? `Phase ${id.slice(4)}` : CON[id].name
      if (!table.has(key)) table.set(key, [`${k ? '' : name}`.padEnd(18), ...moments.map(() => '      ·')])
      const c = cost.get(key)!
      const row = table.get(key)!
      row[m + 1] = (c > -0.003 ? 'best' : `${((Math.exp(c) - 1) * 100).toFixed(0)}%`).padStart(7)
      row[moments.length + 1] = o.map((e) => describe(e, 1, strength)).join(', ')
    })
}
console.log(' '.repeat(18) + moments.map((f) => `${Math.round(f * 100)}%`.padStart(7)).join(''))
for (const r of table.values()) console.log(r.slice(0, moments.length + 1).join(''), ' ', r[moments.length + 1])
