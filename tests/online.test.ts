import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Game } from '../src/core/game'
import { jump } from '../src/core/jump'
import { deeds, fresh, kept, load, loadFree, reach, revive, store, type Save } from '../src/core/save'
import { hear, others, pack, waiting } from '../src/moved'
import type { PhaseId } from '../src/core/types'
import { app } from '../src/ui/app'
import { moveIn, watchOlder } from '../src/ui/older'
import { notice, online, startOnline, type Shared } from '../src/ui/online'
import { whole } from '../src/ui/out'

vi.mock('../src/ui/skyview', () => ({ resetSky() {}, skyMap() {}, skyKey() {} }))

/** The game as the studio's shared script sees it, and what that script tells the game. */
interface Shown { idle(): boolean; describe(text: string): string; write(slot: string, text: string | null): boolean; choose(c: object): Promise<string | undefined> }
let shown: Shown
let tell: Parameters<Shared['openAccount']>[1]
const box = new Map<string, string>()
/** What the browser held when the account was last asked to take it. */
let asked = ''
/** What the script says about why nobody is signed in. */
let left: 'out' | 'ended' | null = null
const check = vi.fn(async () => void (asked = kept()!))
const HOUR = 3600e3
const text = (s: Save) => JSON.stringify(s)
const shared: Shared = { available: true, ACCOUNT_PAGE: '', openAccount: (game, f) => { shown = game as Shown; tell = f; return { usedBefore: () => false, left: () => left, signIn: async () => {}, check } } }

beforeEach(() => begin(new Game(fresh())))
afterEach(() => void vi.useRealTimers())
async function begin(game: Game) {
  box.clear()
  check.mockClear()
  left = null
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) })
  vi.stubGlobal('setInterval', () => 0)
  const page = new EventTarget()
  for (const name of ['addEventListener', 'removeEventListener', 'dispatchEvent'] as const) vi.stubGlobal(name, page[name].bind(page))
  vi.stubGlobal('document', Object.assign(new EventTarget(), { cookie: '' }))
  app.game = game
  ;(app as any).save = () => store(app.game.own)
  app.host = { leave() {}, go() {} } as any
  app.ask = app.away = null
  await startOnline(async () => shared)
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

it('puts away all of the game when its player signs out, and says that it is safe', () => {
  app.game = jump(5, 0.2)
  store(app.game.own)
  app.game.s.energy = 1e300
  app.game.buy(app.game.affordable()[0])
  const now = deeds(text(app.game.own))
  expect(shown.idle()).toBe(true)
  expect(deeds(kept()!)).toBe(now)
  tell({ signedIn: false, status: null })
  shown.write('1', null)
  expect(app.toast).toMatchObject({ title: 'You’re signed out', text: 'Your game is safe here. Sign in to carry on.' })
})

it('tells a player whose sign-in ran out that their game is only saved here', async () => {
  await begin(new Game(at(5)))
  tell({ signedIn: false, status: null })
  expect(notice()).toBeNull()
  left = 'ended'
  expect(notice()).toEqual({ text: 'You’re not signed in. Sign in under Settings to save your game online too.', calm: true })
  app.game = new Game(fresh())
  expect(notice()).toBeNull()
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

it('connects by itself when a game that started offline is back online', async () => {
  vi.useFakeTimers()
  let up = false
  const openAccount = vi.fn(shared.openAccount)
  const load = vi.fn(async () => {
    if (!up) throw new Error('Offline')
    return { ...shared, openAccount }
  })
  await startOnline(load)
  await vi.advanceTimersByTimeAsync(60_000)
  const tries = load.mock.calls.length
  expect(tries).toBeGreaterThan(2)
  expect(openAccount).not.toHaveBeenCalled()
  up = true
  dispatchEvent(new Event('online'))
  await vi.advanceTimersByTimeAsync(0)
  tell({ signedIn: true, status: 'saved' })
  expect(online).toEqual({ signedIn: true, status: 'saved' })
  // Once is enough.
  dispatchEvent(new Event('online'))
  await vi.advanceTimersByTimeAsync(3600e3)
  expect(load).toHaveBeenCalledTimes(tries + 1)
  expect(openAccount).toHaveBeenCalledOnce()
})

it('counts a script as there only when everything it imports is', async () => {
  const files: Record<string, string> = { 'https://s.test/a/one.js': "import { two } from './two.js'", 'https://s.test/a/two.js': "import './one.js'\nimport '../three.js'", 'https://s.test/three.js': '' }
  let down = ''
  vi.stubGlobal('fetch', async (url: string) => new Response(files[url], { status: url === down ? 503 : 200 }))
  await whole('https://s.test/a/one.js')
  for (down of Object.keys(files)) await expect(whole('https://s.test/a/one.js')).rejects.toThrow(down)
})

it('says so for as long as progress doesn’t reach the account, and only to someone who has one', async () => {
  vi.useFakeTimers()
  await begin(new Game(at(5)))
  const says = () => notice()?.text
  const SAFE = 'Your game isn’t reaching your account. It’s safe on this device and goes there by itself.'
  expect(says()).toBeUndefined()
  tell({ signedIn: true, status: 'offline' })
  expect(notice()).toEqual({ text: SAFE, calm: true })
  // It stays while the game tries again.
  tell({ signedIn: true, status: 'saving' })
  expect(says()).toBe(SAFE)
  tell({ signedIn: true, status: 'saved' })
  expect(says()).toBeUndefined()
  // No answer at all is no better.
  tell({ signedIn: true, status: 'saving' })
  expect(says()).toBeUndefined()
  vi.advanceTimersByTime(16_000)
  expect(says()).toBe(SAFE)
  tell({ signedIn: true, status: 'large' })
  expect(says()).toMatch(/too large.*safe on this device/)
  // Nothing is safe here if the browser won't save.
  app.warn = 'Can’t save here.'
  expect(says()).toBeUndefined()
  app.warn = ''
  tell({ signedIn: false, status: null })
  expect(says()).toBeUndefined()
  // The opening stays quiet.
  app.game = new Game(fresh())
  tell({ signedIn: true, status: 'offline' })
  expect(says()).toBeUndefined()
})

/** The old address answers that it has this save. */
const arrive = (s: Save) => hear(pack({ length: 1, key: () => 'parallax.save', getItem: () => text(s) } as unknown as Storage), localStorage)
const at = (phase: PhaseId): Save => ({ ...fresh(Date.now() - HOUR), phase })
const old = () => at(7)

it('starts with the game from the old address when there is none here', () => {
  store(fresh())
  arrive(old())
  moveIn()
  expect(load()!.phase).toBe(7)
  expect(waiting(localStorage)).toBeUndefined()
})

it('goes on with the game from the old address when it comes late and nothing has begun', async () => {
  arrive(old())
  await watchOlder()
  expect([app.game.s.phase, app.ask, waiting(localStorage)]).toEqual([7, null, undefined])
})

it('asks which to play when there is a game here too, and keeps the other', async () => {
  for (const pick of ['here', 'old'] as const) {
    await begin(new Game(at(5)))
    store(app.game.own)
    arrive(old())
    moveIn()
    expect(load()!.phase).toBe(5)
    const settled = watchOlder()
    const question = (app.ask!.view as () => any)()
    const cards = question.type({ answer: () => {} }).props.children.filter((c: any) => c.props?.pick)
    // Both are there to choose from, and closing the question goes on with the one being played.
    expect(cards.map((c: any) => revive(c.props.text).phase)).toEqual([5, 7])
    if (pick === 'here') app.ask!.later()
    else question.props.answer('old')
    await settled
    expect(app.game.s.phase).toBe(pick === 'old' ? 7 : 5)
    expect(others(localStorage).map((t) => revive(t).phase)).toEqual([pick === 'old' ? 5 : 7])
    expect(waiting(localStorage)).toBeUndefined()
  }
})

it('leaves the game from the old address waiting while free play is open', async () => {
  app.game = new Game(at(5))
  app.game.roam(fresh())
  arrive(old())
  await watchOlder()
  expect(app.ask).toBeNull()
  expect(waiting(localStorage)).toBeDefined()
})
