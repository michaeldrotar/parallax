import { describe, expect, it } from 'vitest'
import { parse } from '../src/core/effects'
import { SKY, type Game } from '../src/core/game'
import { jump } from '../src/core/jump'
import { GUIDE } from '../src/data/guide'
import { CONSTELLATIONS, SETS } from '../src/data/constellations'
import type { PhaseId } from '../src/core/types'
import { EMBLEMS } from '../src/data/emblems'
import { TWINS } from '../src/data/twins'
import { outline } from '../src/ui/outline'
import { SkyMap, type Pick } from '../src/ui/sky'

it('lets the arrow keys reach every star', () => {
  const g = jump(4, 0.6)
  const map = new SkyMap(g)
  const at = (p: Pick) => (p.kind === 'star' ? SKY[p.con].stars[p.i] : p.kind === 'dark' ? SKY[`dark.${p.id}`] : SKY['gate.4'])
  const step = (x: number, y: number) => map.select(map.toward(x, y) ?? map.picked)
  step(0, 0)
  const first = map.picked!
  step(1, 0)
  expect(at(map.picked!).x).toBeGreaterThan(at(first).x)
  const seen = new Set<string>()
  const todo: Pick[] = [first]
  while (todo.length) {
    const p = todo.pop()!
    if (seen.has(JSON.stringify(p))) continue
    seen.add(JSON.stringify(p))
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      map.picked = p
      step(x, y)
      todo.push(map.picked)
    }
  }
  const stars = CONSTELLATIONS.flatMap((c) => c.fx.map((_, i) => [c.id, i] as const)).filter(([c, i]) => ['lit', 'open'].includes(g.starState(c, i)!))
  expect(stars.filter(([con, i]) => !seen.has(JSON.stringify({ kind: 'star', con, i })))).toEqual([])
})

it('shows the second star of a double only up close, and only once its star is lit', () => {
  const g = jump(5, 0.9)
  const map = new SkyMap(g)
  const beside = (con: string, i: number, z: number) => {
    const star = SKY[con].stars[i]
    Object.assign(map, { x: star.x, y: star.y, z, picked: { kind: 'star', con, i } })
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => map.toward(x, y)).some((p) => p?.kind === 'twin' && p.con === con && p.i === i)
  }
  for (const id of Object.keys(TWINS)) {
    const [con, i] = [id.split('.')[0], +id.split('.')[1]]
    g.s.stars[id] = 1
    g.touch()
    expect([beside(con, i, 40), beside(con, i, 120)], id).toEqual([false, true])
    delete g.s.stars[id]
    g.touch()
    expect(beside(con, i, 120), id).toBe(false)
  }
})

it('keeps every double with the star it is about', () => {
  expect(Object.keys(TWINS).map((id) => SKY[id.split('.')[0]].stars[+id.split('.')[1]].name)).toEqual(['δ2 Lyra', 'ε2 Lyra', 'δ Cepheus'])
})

it('has a word for every phase', () => {
  expect(Object.values(GUIDE).every((x) => x.play && x.keys && x.build && x.aim)).toBe(true)
})

it('never lets plain energy be the obvious star to buy', () => {
  const plain = CONSTELLATIONS.flatMap((c) => c.fx.flatMap((f) => parse(f).options[0])).filter((e) => 'stat' in e && e.stat === 'energy')
  expect(plain.every((e) => 'per' in e && e.per && e.v <= 1.05)).toBe(true)
})

/** Light every star of a constellation, or all but the last. */
const light = (g: Game, con: string, short = 0) => {
  const n = CONSTELLATIONS.find((c) => c.id === con)!.fx.length
  for (let i = 0; i < n - short; i++) g.s.stars[`${con}.${i}`] ??= 1
  if (short) delete g.s.stars[`${con}.${n - 1}`]
  g.touch()
}
const power = (g: Game, id: string) => g.powers().find((x) => x.id === id)

describe('powers', () => {
  it('come with the last star of a constellation, as a choice that can be switched', () => {
    const g = jump(4, 0.3)
    light(g, 'Sge', 1)
    expect(power(g, 'Sge')).toBeUndefined()
    const active = g.stat('active')
    light(g, 'Sge')
    expect(g.unseen().map((x) => x.id)).toContain('Sge')
    g.choose('Sge', 0)
    expect(g.stat('active')).toBeGreaterThan(active + 0.5)
    g.choose('Sge', 1)
    expect(g.stat('active')).toBeLessThan(active + 0.5)
    g.see()
    expect(g.unseen()).toEqual([])
  })

  it('can strengthen one another', () => {
    const g = jump(4, 0.3)
    light(g, 'Boo')
    light(g, 'Sge')
    g.choose('Boo', 0)
    g.choose('Sge', 0)
    const quick = g.stat('l.quick')
    g.choose('Sge', 1)
    expect(g.stat('l.quick')).toBeGreaterThan(quick * 1.1)
  })

  it('fold into one constellation power when their phase is over', () => {
    const g = jump(4, 0.95)
    light(g, 'Boo')
    expect(power(g, 'Boo')).toBeDefined()
    expect(power(g, 'set.4')).toBeUndefined()
    g.enter(5)
    expect(power(g, 'Boo')).toBeUndefined()
    expect(g.unseen().map((x) => x.id)).toContain('set.4')
  })

  it('from phases gone by stay useful by changing with the phase', () => {
    for (let p = 4 as PhaseId; p <= 10; p++) {
      const g = jump(p, 0.5)
      // Pairs: something of this phase's own.
      g.choose('set.3', 1)
      const prefix = `${'lradgnh'[p - 4]}.`
      expect(power(g, 'set.3')!.options[0].every((e) => 'stat' in e && e.stat.startsWith(prefix)), `phase ${p}`).toBe(true)
    }
  })

  it('gain a third choice halfway through the first life, and have it from the start in later ones', () => {
    const choices = (g: Game) => power(g, 'set.2')!.options.length
    const g = jump(6, 0.9)
    expect(choices(g)).toBe(2)
    g.see()
    g.enter(7)
    expect(choices(g)).toBe(3)
    expect(g.unseen().map((x) => x.id)).toContain('set.2')
    const later = jump(4, 0.1)
    later.s.cycle = 2
    expect(choices(later)).toBe(3)
  })

  it('always offer something to choose between', () => {
    for (const src of [...CONSTELLATIONS.map((c) => c.power), ...Object.values(SETS)]) expect(parse(src).options.length, src).toBeGreaterThan(1)
  })

  it('of the first court reward either long volleys or fresh ones', () => {
    const g = jump(3, 0.5)
    g.choose('set.2', 0)
    const long = [g.stat('rallyPow'), g.stat('opening')]
    g.choose('set.2', 1)
    expect(g.stat('rallyPow')).toBeLessThan(long[0])
    expect(g.stat('opening')).toBeGreaterThan(long[1])
  })
})

it('gives every option of every power a sign of its own, in a colour that differs from the others beside it', () => {
  const all = [...CONSTELLATIONS.map((c) => [c.id, c.power]), ...Object.entries(SETS).map(([p, src]) => [`set.${p}`, src])]
  for (const [id, src] of all) {
    expect(EMBLEMS[id], id).toHaveLength(parse(src).options.length)
    expect(new Set(EMBLEMS[id].map((x) => x.color)).size, id).toBe(EMBLEMS[id].length)
  }
  const signs = Object.values(EMBLEMS).flat().map((x) => outline(x.icon))
  expect(new Set(signs).size).toBe(signs.length)
})
