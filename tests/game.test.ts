import { beforeEach, describe, expect, it } from 'vitest'
import { dreamBot } from '../src/core/bots'
import { parse } from '../src/core/effects'
import { everything } from '../src/core/free'
import { Game, PRICES, SKY } from '../src/core/game'
import { jump } from '../src/core/jump'
import { decode, encode, fresh, load, store } from '../src/core/save'
import type { PhaseId } from '../src/core/types'
import { CONSTELLATIONS, DARK_STARS, GATES, SETS } from '../src/data/constellations'

const HOUR = 3600e3
/** A game with its own clock. */
function at(phase: PhaseId, f = 0.5) {
  const g = jump(phase, f, 0)
  let clock = 0
  g.now = () => clock
  return { g, wait: (ms: number) => g.away((clock += ms)), set: (ms: number) => (clock = ms) }
}
/** Spend all the saved time without buying anything. Returns the energy it made. */
function spendAll(g: Game) {
  const e = g.s.energy
  while (g.s.saved > 0) g.spend(g.s.saved)
  return g.s.energy - e
}
const finish = (g: Game, con: string) => {
  CONSTELLATIONS.find((c) => c.id === con)!.fx.forEach((_, i) => (g.s.stars[`${con}.${i}`] = 1))
  g.touch()
}

describe('the sky', () => {
  it('has a star for every effect, all of them joined up', () => {
    for (const c of CONSTELLATIONS) {
      const { stars, edges } = SKY[c.id]
      expect(stars.length, c.id).toBe(c.fx.length)
      const seen = new Set([0])
      for (let k = 0; k < stars.length; k++) for (const [a, b] of edges) if (seen.has(a) || seen.has(b)) seen.add(a).add(b)
      expect(seen.size, c.id).toBe(stars.length)
    }
  })

  it('has a price for every star and gate in every life', () => {
    PRICES.forEach((p, life) => {
      for (const c of CONSTELLATIONS)
        c.fx.forEach((f, i) => {
          for (let r = 0; r < parse(f).ranks; r++) expect(p.cost[`${c.id}.${i}`]?.[r], `life ${life + 1} ${c.id}.${i} rank ${r}`).toBeGreaterThan(0)
        })
      for (const g of GATES) expect(p.gate[g.to], `life ${life + 1} gate ${g.to}`).toBeGreaterThan(0)
    })
  })

  it('opens the first star only once the ball has been met', () => {
    const g = new Game(fresh(0))
    g.s.energy = 1e6
    expect(g.buy('Lyr.0')).toBe(false)
    g.s.count.hits = 4
    expect(g.starState('Lyr', 0)).toBe('open')
    expect(g.buy('Lyr.0')).toBe(true)
    expect(g.stat('speed')).toBeGreaterThan(new Game(fresh(0)).stat('speed'))
  })

  it('charges for a star, and rewards a finished constellation', () => {
    const { g } = at(2, 0)
    g.s.energy = 1e9
    const told: string[] = []
    g.on((e) => e.type === 'constellation' && told.push(e.id))
    for (let i = 0; i < 6; i++) {
      const before = g.s.energy
      const cost = g.cost(`Lyr.${i}`)
      if (g.maxed(`Lyr.${i}`)) continue
      expect(g.buy(`Lyr.${i}`), `Lyr.${i}`).toBe(true)
      expect(g.s.energy).toBeCloseTo(before - cost, 3)
    }
    expect(told).toEqual(['Lyr'])
  })
})

describe('time', () => {
  it.each([4, 5, 6, 7, 8, 9, 10] as PhaseId[])('saves all time away in phase %i, and earns as much from it as staying would have', (p) => {
    const { g, wait } = at(p)
    const e = g.s.energy
    wait(24 * HOUR)
    expect(g.s.energy).toBe(e)
    expect(g.s.saved).toBe(24 * 3600)
    const here = at(p).g
    for (let i = 0; i < 24 * 60; i++) here.tick(60)
    const got = spendAll(g)
    expect(got / (here.s.energy - e)).toBeGreaterThan(0.99)
    expect(got / (here.s.energy - e)).toBeLessThan(1.01)
  })

  it('stops spending saved time when a new star is within reach, and keeps the rest', () => {
    const { g, wait } = at(5)
    g.s.energy = 0
    wait(30 * 24 * HOUR)
    const before = g.s.saved
    expect(g.affordable()).toEqual([])
    expect(g.spend(before)).toBe(true)
    expect(g.affordable().length).toBeGreaterThan(0)
    expect(g.s.saved).toBeGreaterThan(0)
    expect(g.s.saved).toBeLessThan(before)
  })

  it('makes more of a week when stars are lit along the way', () => {
    const total = (stops: boolean) => {
      const { g, wait } = at(5)
      wait(7 * 24 * HOUR)
      while (g.s.saved > 0) {
        g.spend(g.s.saved)
        while (stops && g.affordable().some((id) => g.buy(id)));
      }
      return g.s.total
    }
    expect(total(true)).toBeGreaterThan(total(false) * 1.2)
  })

  it('lets a moment away simply pass', () => {
    const { g, wait } = at(5)
    expect(wait(60e3).energy).toBeGreaterThan(0)
    expect(g.s.saved).toBe(0)
  })

  it('never earns when the clock goes backwards', () => {
    const { g, set } = at(5)
    set(-5 * HOUR)
    const e = g.s.energy
    g.away()
    expect(g.s.energy).toBe(e)
  })

  it('forgives a clock that was wrong', () => {
    const { g, set } = at(6)
    g.s.dark = ['memory', 'tides']
    set(365 * 24 * HOUR)
    g.holdTide(1)
    set(0)
    g.away()
    g.tick(1.1)
    set(10 * HOUR)
    expect(g.holdTide(-1)).toBe(true)
  })

  it('makes an hour of good play worth about a day', () => {
    const idle = at(5)
    idle.wait(24 * HOUR)
    const day = spendAll(idle.g)
    const { g } = at(5)
    const e = g.s.energy
    for (let i = 0; i < 3600; i += 10) {
      g.playRate = 0
      g.reward(200)
    }
    expect((g.s.energy - e) / day).toBeGreaterThan(0.6)
    expect((g.s.energy - e) / day).toBeLessThan(2.5)
  })

})

it('makes the same of saved time however it is held', () => {
  const total = (sec: number) => {
    const { g, wait } = at(6)
    wait(48 * HOUR)
    while (g.s.saved > 0) g.spend(sec)
    return g.s.total
  }
  const once = total(1e9)
  for (const sec of [20, 700, 40000]) expect(total(sec) / once).toBeCloseTo(1, 2)
})

it('pays nothing for play while the scene runs ahead', () => {
  const { g } = at(5)
  g.coasting = true
  const before = structuredClone(g.s)
  expect(g.reward(100)).toBe(0)
  g.bump('feat.catches', 25)
  g.best('feat.catchRow', 60)
  expect(g.s).toEqual(before)
})

it('offers a first star that four hits always pay for', () => {
  for (const [life] of PRICES.entries()) {
    const g = new Game({ ...fresh(0), cycle: life + 1 })
    g.s.count.hits = 4
    g.s.energy = 1
    expect(g.canBuy('Lyr.0')).toBe(true)
  }
})

describe('gates', () => {
  it('stay shut until every star of the phase is as bright as it gets', () => {
    const { g } = at(3, 1)
    g.s.energy = 1e299
    expect(g.gate()!.ready).toBe(true)
    g.s.stars['CrB.2'] = 1
    g.touch()
    expect(g.finished).toContain('CrB')
    expect(g.openGate()).toBe(false)
    expect(g.buy('CrB.2')).toBe(true)
    expect(g.openGate()).toBe(true)
  })

  it('stay shut until every constellation of the phase is finished', () => {
    const { g } = at(3, 1)
    g.s.energy = 1e299
    const [con] = CONSTELLATIONS.filter((c) => c.phase === 3 && !c.dream)
    delete g.s.stars[`${con.id}.0`]
    g.touch()
    expect(g.stat('energy')).toBeGreaterThan(0)
    expect(g.openGate()).toBe(false)
  })

  it('open for a finished constellation and enough energy, then start the next phase', () => {
    for (const from of [2, 3, 4, 5, 6, 7, 8, 9] as PhaseId[]) {
      const { g } = at(from, 1)
      g.s.energy = 0
      expect(g.openGate(), `gate ${from} for nothing`).toBe(false)
      const rate = g.rate()
      g.s.energy = 1e299
      expect(g.openGate(), `gate ${from}`).toBe(true)
      expect(g.s.phase).toBe(from + 1)
      if (from > 3) expect(g.rate(), `rate after gate ${from}`).toBeGreaterThanOrEqual(rate)
    }
  })
})

describe('falling in', () => {
  const fallen = () => {
    const x = at(10, 1)
    for (let n = 0; n < 100 && !x.g.canFall; n++) {
      x.g.s.energy = 1e299
      const id = x.g.edible().find((e) => x.g.swallow(e))
      expect(id).toBeDefined()
    }
    return x
  }

  it('keeps counting towards achievements from one life to the next', () => {
    const { g } = fallen()
    g.bump('feat.embers', 500)
    const { tally } = g.s
    g.fall()
    expect(g.s.tally).toEqual(tally)
    g.bump('feat.embers', 250)
    g.tick(2)
    expect(g.s.firsts).toContain('embers')
  })

  it('waits until every constellation is given up', () => {
    expect(at(10, 0.5).g.fall()).toBe(false)
  })

  it('wakes in the dark with echoes and memories, and nothing else', () => {
    const { g } = fallen()
    const { firsts, allTime } = g.s
    expect(g.fall()).toBe(true)
    expect(g.s).toMatchObject({ phase: 1, cycle: 2, energy: 0, stars: {}, swallowed: [], firsts, allTime })
    expect(g.s.echoes).toBeGreaterThanOrEqual(6)
    expect(g.pace()).toBeGreaterThan(2)
  })

  it('lets the player spend echoes on powers, in order', () => {
    const { g } = fallen()
    g.fall()
    const later = DARK_STARS.find((d) => d.after)!
    expect(g.darkOpen(later.id)).toBe(false)
    g.s.echoes = 1000
    for (let n = 0; n < 20; n++) for (const d of DARK_STARS) g.buyDark(d.id)
    expect(g.s.dark.length).toBe(DARK_STARS.length)
  })
})

describe('later lives', () => {
  let g: Game
  let wait: (ms: number) => unknown
  beforeEach(() => {
    ;({ g, wait } = at(7, 0.6))
    g.s.dark = DARK_STARS.map((d) => d.id)
    g.s.cycle = 3
    g.s.echoTotal = 20
    g.touch()
  })

  it('gathers shadow on the far side, and spends it to strengthen a star', () => {
    g.s.crossed = true
    g.touch()
    wait(24 * HOUR)
    spendAll(g)
    expect(g.s.shadow).toBeGreaterThan(10)
    g.s.crossed = false
    g.touch()
    const id = 'Lyr.2'
    expect(g.reflect(id)).toBe(true)
    expect(g.reflect(id)).toBe(false)
  })

  it('raises a limited number of finished constellations', () => {
    const before = g.stat('a.density')
    g.s.ascendant = []
    g.toggleAscendant('Tau')
    expect(g.stat('a.density')).toBeGreaterThan(before)
    g.toggleAscendant('Tau')
    const ok = g.finished.map((c) => g.toggleAscendant(c)).filter(Boolean).length
    expect(ok).toBe(Math.floor(g.stat('ascend')))
  })

  it('ties finished constellations, without crossings', () => {
    const [a, b] = g.finished
    const before = g.stat('energy')
    expect(g.tie(a, b)).toBe(true)
    expect(g.stat('energy')).toBeGreaterThan(before)
    expect(g.tie(a, b)).toBe(false)
    const locked = CONSTELLATIONS.find((c) => !g.finished.includes(c.id))!.id
    expect(g.tie(a, locked)).toBe(false)
  })

  it('saves more time than passed once lost hours are found', () => {
    wait(12 * HOUR)
    expect(g.s.saved).toBeGreaterThan(15 * 3600)
  })

  it('turns the lost hours of older saves into saved time', () => {
    const { saved, ...old } = g.s
    expect(decode(encode({ ...old, hours: 5 } as any)).saved).toBe(5 * 3600)
  })

  it('lets a tide be held once, then rest', () => {
    expect(g.holdTide(1)).toBe(true)
    expect(g.tide()).toBe(1)
    expect(g.holdTide(-1)).toBe(false)
  })

  it('carries chosen constellations through the fall', () => {
    finish(g, 'Lyr')
    expect(g.toggleKeep('Lyr')).toBe(true)
    g.s.phase = 10
    for (const c of CONSTELLATIONS) if (!c.dream) g.s.swallowed.push(c.id)
    g.touch()
    expect(g.fall()).toBe(true)
    expect(Object.keys(g.s.stars).every((k) => k.startsWith('Lyr.'))).toBe(true)
    expect(g.stat('energy')).toBeGreaterThan(1)
  })

  it('leaves a kept constellation asleep until its part of the sky comes round', () => {
    g.s.stars = {}
    g.s.phase = 1
    g.touch()
    const bare = g.stat('energy')
    finish(g, 'Peg')
    expect(g.stat('energy')).toBe(bare)
    g.s.phase = 5
    g.touch()
    expect(g.stat('energy')).toBeGreaterThan(bare)
  })

  it('keeps an hour of play worth about a day, however fast time runs', () => {
    g.s.echoTotal = 97
    g.s.dark = []
    g.touch()
    const day = g.pace() * 86400
    const t = g.s.tau
    for (let i = 0; i < 180; i++) {
      g.playRate = 0
      g.reward(400)
    }
    expect((g.s.tau - t) / day).toBeGreaterThan(0.6)
    expect((g.s.tau - t) / day).toBeLessThan(2)
  })

  it('will not reflect a star that has nothing to strengthen', () => {
    g.s.shadow = 1e6
    expect(g.s.stars['Cas.3']).toBe(1)
    expect(g.reflect('Cas.3')).toBe(false)
    expect(g.s.shadow).toBe(1e6)
  })

  it('stays finite with everything in use', () => {
    dreamBot(g, 1)
    wait(30 * 24 * HOUR)
    spendAll(g)
    for (const n of [g.rate(), g.pace(), g.s.energy, g.s.total]) expect(Number.isFinite(n)).toBe(true)
  }, 20000)
})

describe('saves', () => {
  it('survive a round trip as text', () => {
    const { g } = at(6)
    expect(decode(encode(g.s))).toEqual(JSON.parse(JSON.stringify(g.s)))
  })

  it('from before the prices changed keep their stars, with energy for the next one only', () => {
    const { g } = at(4)
    const { era, ...old } = g.s
    const now = new Game(decode(encode({ ...old, energy: 1e30, legacy: 1e30 } as any)))
    expect(now.s.stars).toEqual(g.s.stars)
    expect(now.affordable().length).toBeGreaterThan(0)
    expect(now.s.energy).toBeLessThan(now.gate()!.cost)
    expect(now.rate()).toBeLessThan(g.rate() * 10)
    const again = new Game(decode(encode({ ...now.s, energy: 1e30 })))
    expect(again.s.energy).toBe(1e30)
  })

  it('refuse text that is not a save', () => {
    for (const bad of ['', 'hello', 'PARALLAX1.', 'PARALLAX1.e30=']) expect(() => decode(bad)).toThrow()
  })

  it('set aside a save that cannot be read, instead of losing it', () => {
    const box: Record<string, string> = {}
    ;(globalThis as any).localStorage = { getItem: (k: string) => box[k] ?? null, setItem: (k: string, v: string) => void (box[k] = v), removeItem: (k: string) => void delete box[k] }
    store(fresh(5))
    expect(load()!.created).toBe(5)
    const [key] = Object.keys(box)
    box[key] = '{"v":1,"ener'
    expect(load()).toBeNull()
    store(fresh())
    expect(Object.values(box)).toContain('{"v":1,"ener')
  })
})

it('rewards playing with energy for as long as the phase lasts', () => {
  const g = jump(4, 0.5)
  const [rate, active] = [g.rate(), g.stat('energy')]
  const told: string[] = []
  g.on((e) => e.type === 'feat' && told.push(e.text))
  for (let i = 0; i < 100; i++) g.bump('feat.sparks')
  g.best('feat.sparkRow', 30)
  expect(told).toEqual(['Catch 100 sparks', 'Catch 25 sparks in a row'])
  expect(g.stat('energy') / active).toBeCloseTo(1.2)
  expect(g.rate() / rate).toBeCloseTo(1.2, 1)
  // The next phase starts level, whether or not anyone played this one.
  const idle = jump(4, 0.5)
  for (const x of [g, idle]) {
    x.s.firsts = []
    x.enter(5)
  }
  expect(g.stat('energy')).toBeCloseTo(idle.stat('energy'))
  expect(g.feats().every((f) => f.phase === 5 && f.have === 0)).toBe(true)
})

describe('free play', () => {
  const free = (p: PhaseId, own = at(6)) => {
    own.g.away()
    own.g.roam(everything(p, own.g.s))
    return own
  }

  it('opens with the Loop, for the phases left behind, and for all of them in later lives', () => {
    expect(at(3).g.places()).toEqual([])
    expect(at(4).g.places()).toEqual([1, 2, 3])
    const { g } = at(2)
    g.s.cycle = 2
    expect(g.places()).toHaveLength(10)
  })

  it('leaves no trace in the player’s own game, which is only away', () => {
    const own = at(6)
    const { g: idle } = at(6)
    const { g, set } = own
    const s = g.s
    g.away()
    const before = structuredClone({ ...s, last: 0 })
    free(3, own)
    set(3600e3)
    g.tick(1)
    g.reward(5000)
    g.hit(1e30, 1)
    expect({ ...structuredClone(s), last: 0 }).toEqual(before)
    expect(g.own).toBe(s)
    expect(g.resume()!.saved).toBe(3600)
    expect(g.s).toBe(s)
    idle.away()
    idle.away(3600e3)
    expect(s.saved).toBe(idle.s.saved)
    expect(g.resume()).toBeNull()
  })

  it('still earns the achievements of playing by hand, which last through every life', () => {
    const { g } = free(4)
    const [had, energy] = [g.own.firsts.length, g.own.energy]
    g.bump('feat.sparks', 600)
    g.roam(everything(4, g.own))
    g.bump('feat.sparks', 400)
    g.tick(2)
    expect(g.own.firsts).toContain('sparks')
    expect([g.own.firsts.length, g.own.energy]).toEqual([had + 1, energy])
    const again = decode(encode(g.own))
    expect(again.tally['feat.sparks']).toBeGreaterThanOrEqual(1000)
    expect(again.firsts).toContain('sparks')
  })

  it('counts the time away once, however many phases are played and however often the game is loaded', () => {
    const { g, set } = free(2)
    set(1000e3)
    g.roam(everything(4, g.own))
    const again = new Game(decode(encode(g.own)))
    again.now = () => 2000e3
    again.roam(g.s, again.s.last)
    expect(again.resume()!.saved).toBe(2000)
  })

  it('has every star of the phase and every power, and nothing to earn, buy or reach', () => {
    for (let p = 1 as PhaseId; p <= 10; p++) {
      const { g } = free(p)
      g.tick(1)
      const seen = CONSTELLATIONS.filter((c) => !c.dream && (c.phase <= p || c.id === 'Lyr'))
      expect(seen.every((c) => c.fx.every((_, i) => g.maxed(`${c.id}.${i}`))), `phase ${p}`).toBe(true)
      expect(g.powers().every((x) => x.options.length === parse(x.id.startsWith('set.') ? SETS[+x.id.slice(4)] : CONSTELLATIONS.find((c) => c.id === x.id)!.power).options.length)).toBe(true)
      expect([g.reward(100), g.hit(100, 1), g.rate(), g.s.energy, g.goals(), g.gate(), g.openGate(), g.canFall, g.feats()]).toEqual([0, 0, 0, 0, [], null, false, false, []])
      expect(g.s.phase).toBe(p)
    }
  })

  it('switches stars, constellations and powers off and on, and the scene grows with them', () => {
    const { g } = free(3)
    const flags = ['charge', 'magnet'] as const
    expect(g.progress()).toBe(1)
    g.flip(['Cyg.0'], false)
    expect([g.has('charge'), g.isOn('Cyg'), g.isOn('Cyg.0'), g.isOn('Cyg.1')]).toEqual([false, false, false, true])
    g.flip(['Gem', 'Cyg', 'CrB', 'Aql'], false)
    expect([g.progress(), ...flags.map((f) => g.has(f))]).toEqual([0, false, false])
    g.flip(['Gem', 'Cyg', 'CrB', 'Aql'], true)
    expect([g.progress(), ...flags.map((f) => g.has(f))]).toEqual([1, true, true])
    g.choose('Aql', 0)
    const hit = g.stat('hit')
    g.choose('Aql', -1)
    expect(g.stat('hit')).toBeLessThan(hit)
  })

  it('puts parts away with the star that brought them, and back in their places', () => {
    for (const [p, star] of [[4, 'Dra.1'], [5, 'Cep.1'], [7, 'Lib.0']] as const) {
      const { g } = free(p)
      const l = g.engine()!.l
      const cells = (): string[] => l.ring ?? l.cells
      const part = p === 4 ? 'split' : p === 5 ? 'collector' : 'radiator'
      if (!cells().includes(part)) cells()[0] = part
      const before = [...cells()]
      g.flip([star], false)
      expect(cells(), part).not.toContain(part)
      g.flip([star], true)
      expect(cells()).toEqual(before)
    }
  })

  it('lets the black hole take constellations and give them back', () => {
    const { g } = free(10)
    expect(g.progress()).toBe(0)
    g.flip(['Lyr', 'Boo'], false)
    expect(g.s.swallowed).toEqual(['Lyr', 'Boo'])
    expect(g.progress()).toBeGreaterThan(0)
    g.flip(['Lyr', 'Boo'], true)
    expect(g.progress()).toBe(0)
  })
})
