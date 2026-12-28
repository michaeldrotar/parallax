import { expect, it } from 'vitest'
import { jump } from '../src/core/jump'
import { known, loopEngine, play, slots, type LoopState } from '../src/phases/loop/engine'

/** The Loop with nothing but these stars. */
function loop(stars: Record<string, number>) {
  const g = jump(4, 0.02, 0)
  for (const k of Object.keys(g.s.stars)) if (/^(Boo|Dra|Aur|Sge)\./.test(k)) delete g.s.stars[k]
  Object.assign(g.s.stars, stars)
  g.touch()
  const l = g.engine()!.l as LoopState
  l.ring = []
  l.level = {} as LoopState['level']
  loopEngine.tick(g, l, 0.01)
  return { g, l }
}
const dra = (n: number, from = 0) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`Dra.${from + i}`, 1]))

it('starts with a few beats, all of them filled, and every new one is a Pulse', () => {
  const { g, l } = loop({})
  expect(slots(g)).toBe(3)
  expect(l.ring.slice(0, 3)).toEqual(['pulse', 'pulse', 'pulse'])
  Object.assign(g.s.stars, dra(14))
  g.touch()
  loopEngine.tick(g, l, 0.01)
  expect(slots(g)).toBeGreaterThan(3)
  expect(Array.from({ length: slots(g) }, (_, i) => l.ring[i])).toEqual(Array(slots(g)).fill('pulse'))
})

it('asks for a different loop as its stars are lit', () => {
  /** The best loop of these stars, found by trying every one. */
  const best = (stars: Record<string, number>) => {
    const { g, l } = loop(stars)
    const kinds = known(g).filter((b) => b !== 'mirror')
    let [top, ring] = [0, '']
    const n = slots(g)
    for (let k = 0; k < kinds.length ** n; k++) {
      const r = Array.from({ length: n }, (_, i) => kinds[Math.floor(k / kinds.length ** i) % kinds.length])
      const { total } = play(g, l, r)
      if (total > top) [top, ring] = [total, r.join(' ')]
    }
    return ring
  }
  const rings = [0, 1, 2, 3, 4, 5].map((n) => best({ ...dra(n), ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`Boo.${i}`, 1])) }))
  expect(new Set(rings).size).toBeGreaterThanOrEqual(4)
})
