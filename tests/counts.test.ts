import { beforeEach, expect, it } from 'vitest'
import { Game } from '../src/core/game'
import { fresh } from '../src/core/save'
import { CONS } from '../src/core/stars'
import { follow, seen } from '../src/ui/counts'

const page = globalThis as { counts?: [string, Record<string, unknown>][]; counting?: () => Record<string, unknown> }
const events = (name: string) => page.counts!.filter(([event]) => event === name).map(([, facts]) => facts)
beforeEach(() => { page.counts = [] })

it('says how far a player gets and which powers they use', () => {
  const g = new Game(fresh())
  follow(g, false)
  expect(events('game_started')).toEqual([{ returning: false, phase: 1, life: 1 }])
  g.enter(2)
  const con = CONS.find((c) => c.phase === 2 && !c.dream)!
  g.s.energy = 1e300
  while (!g.finished.includes(con.id)) for (const id of g.affordable()) if (id.startsWith(`${con.id}.`)) g.buy(id)
  g.choose(con.id, 1)
  g.s.created -= 2.5 * 864e5
  g.enter(3)
  const [{ constellation, phase }] = events('constellation_finished')
  expect(phase).toBe(2)
  expect(events('phase_reached')).toEqual([{ phase: 2, life: 1, days: 0, powers: [] }, { phase: 3, life: 1, days: 2, powers: [`${constellation} 2`] }])
})

it('says where a player leaves and what they opened since the last time', () => {
  const g = new Game(fresh())
  follow(g, true)
  g.enter(2)
  seen('journal')
  seen('journal')
  expect(page.counting!()).toEqual({ phase: 2, life: 1, progress: 0, free_play: false, opened: ['journal'] })
  expect(page.counting!().opened).toEqual([])
})
