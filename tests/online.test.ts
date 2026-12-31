import { beforeEach, expect, it, vi } from 'vitest'
import { Game } from '../src/core/game'
import { jump } from '../src/core/jump'
import { deeds, fresh, kept, load, loadFree, reach, revive, store, type Save } from '../src/core/save'
import { app } from '../src/ui/app'
import { startOnline, type Shared } from '../src/ui/online'

vi.mock('../src/ui/skyview', () => ({ resetSky() {}, skyMap() {}, skyKey() {} }))

/** The game as the studio's shared script sees it, and what that script tells the game. */
interface Shown { idle(): boolean; describe(text: string): string; write(slot: string, text: string | null): boolean; choose(c: object): Promise<string | undefined>; adopt(texts: string[]): Promise<boolean> }
let shown: Shown
let tell: Parameters<Shared['openAccount']>[1]
const box = new Map<string, string>()
/** What the browser held when the account was last asked to take it. */
let asked = ''
const check = vi.fn(async () => void (asked = kept()!))
const HOUR = 3600e3
const text = (s: Save) => JSON.stringify(s)

beforeEach(() => begin(new Game(fresh())))
async function begin(game: Game) {
  box.clear()
  check.mockClear()
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) })
  vi.stubGlobal('setInterval', () => 0)
  app.game = game
  ;(app as any).save = () => store(app.game.own)
  app.host = { leave() {}, go() {} } as any
  app.ask = app.away = null
  await startOnline(async () => ({ available: true, ACCOUNT_PAGE: '', openAccount: (game, f) => { shown = game as Shown; tell = f; return { usedBefore: () => false, signIn: async () => {}, check } } }))
  tell({ signedIn: true, status: 'saved' })
}

it.each([2, 5, 6, 7, 8, 9, 10] as const)('tells time that passes in phase %i from what the player does', (phase) => {
  const g = jump(phase, 0.5)
  const before = deeds(text(g.s))
  for (let i = 0; i < 600; i++) g.tick(1)
  g.away(g.now() + 30 * HOUR)
  expect(deeds(text(g.s))).toBe(before)
  g.s.energy = 1e300
  g.buy(g.affordable()[0])
  expect(deeds(text(g.s))).not.toBe(before)
})

it('keeps no game in the account until there is one', () => {
  expect(kept()).toBeNull()
  store(fresh())
  expect(kept()).toBeNull()
  store({ ...fresh(), cycle: 2 })
  expect(revive(kept()!).cycle).toBe(2)
  box.set('parallax.save', 'damaged')
  expect(kept()).toBeUndefined()
})

it('asks before a new game takes the place of one that could not be read', () => {
  box.set('stay-put-account', '{"user":"ada","saves":{"1":{"revision":3}},"aside":{"ben":1}}')
  box.set('parallax.save', 'damaged')
  expect(load()).toBeNull()
  expect(kept()).toBeNull()
  expect(box.get('parallax.save.unread')).toBe('damaged')
  expect(JSON.parse(box.get('stay-put-account')!)).toEqual({ user: 'ada', aside: { ben: 1 } })
})

it('goes on with a save from another device, and counts the time since once', () => {
  const now = Date.now()
  // This device has been left alone for longer, with free play open.
  const old = jump(5, 0.2, now - 50 * HOUR).s
  store(old, fresh())
  app.game = new Game(load()!)
  app.game.away()
  app.game.s.settings.mute = true
  const other = jump(7, 0.5, now - 10 * HOUR).s
  other.saved = 0
  expect(shown.write('1', text(other))).toBe(true)
  expect(app.game.s.phase).toBe(7)
  expect(app.game.s.saved / 3600).toBeCloseTo(10, 1)
  expect(app.game.s.settings.mute).toBe(true)
  expect([load()!.phase, loadFree()]).toEqual([7, null])
  expect(deeds(kept()!)).toBe(deeds(text(other)))
})

it('starts a new game when the account has none, and leaves a damaged save alone', () => {
  app.game = jump(5, 0.2)
  store(app.game.s)
  expect(shown.write('1', 'damaged')).toBe(false)
  expect(app.game.s.phase).toBe(5)
  expect(shown.write('1', null)).toBe(true)
  expect([app.game.s.phase, kept()]).toEqual([1, null])
})

it('is not interrupted in free play or by a second question', async () => {
  expect(shown.idle()).toBe(true)
  app.game = jump(5, 0.2)
  app.game.roam(fresh())
  expect(shown.idle()).toBe(false)
  app.game.resume()
  const clash = { here: text(jump(5, 0.2).s), online: text(jump(7, 0.2).s), savedAt: 0 }
  const answer = shown.choose(clash)
  expect(shown.idle()).toBe(false)
  app.ask!.later()
  expect(await answer).toBeUndefined()
  // It has been put off, so it waits for the player to come back to it.
  expect(await shown.choose(clash)).toBeUndefined()
  expect(app.ask).toBeNull()
})

/** Give up everything there is, and fall in. */
function fall(g: Game) {
  while (!g.canFall) {
    g.s.energy = 1e300
    for (const id of g.affordable()) g.buy(id)
    for (const id of g.edible()) if (g.swallow(id)) break
  }
  check.mockClear()
  g.fall()
}

it.each<[string, () => Game, (g: Game) => void, (s: Save) => unknown]>([
  ['a new phase', () => jump(5, 0.5), (g) => g.enter(6), (s) => s.phase === 6],
  ['a finished constellation', () => jump(2, 0), (g) => {
    const had = g.finished.length
    while (g.finished.length === had) {
      g.s.energy = 1e300
      check.mockClear()
      g.buy(g.affordable()[0])
    }
  }, (s) => new Game(s).finished.length > new Game(jump(2, 0).s).finished.length],
  ['a new life', () => jump(10, 1), fall, (s) => s.cycle === 2],
])('sends %s to the account at once', async (_name, from, happen, there) => {
  await begin(from())
  happen(app.game)
  expect(check).toHaveBeenCalledOnce()
  expect(there(revive(asked))).toBe(true)
  // Someone who is signed out has no account to send it to.
  await begin(from())
  tell({ signedIn: false, status: null })
  happen(app.game)
  expect(check).not.toHaveBeenCalled()
})

it('counts a new life as further than any one before it', () => {
  const g = jump(10, 1)
  const before = reach(text(g.s))
  expect(before).toBeGreaterThan(reach(text(jump(9, 1).s)))
  fall(g)
  expect(reach(text(g.s))).toBeGreaterThan(before)
})

it('says which game it is', () => {
  expect(shown.describe(text({ ...fresh(), phase: 7, cycle: 2, stars: { 'gate.1': 1, 'Lyr.0': 1, 'Lyr.1': 2 } }))).toBe('Life 2, The Sphere, 2 stars')
})
