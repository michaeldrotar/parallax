import { expect, it, vi } from 'vitest'
import { FIRST, hear, others, pack, receive, SECOND, settle, take, waiting, wanted } from '../src/moved'

function box(start: Record<string, string> = {}) {
  const all = new Map(Object.entries(start))
  return {
    get length() { return all.size },
    key: (i: number) => [...all.keys()][i] ?? null,
    getItem: (k: string) => all.get(k) ?? null,
    setItem: (k: string, v: string) => void all.set(k, v),
    removeItem: (k: string) => void all.delete(k),
    all: () => Object.fromEntries(all),
  } as unknown as Storage & { all(): Record<string, string> }
}
const save = (s: string) => ({ 'parallax.save': s })
const never = (q: string) => { throw new Error(`Asked: ${q}`) }

/** Three addresses in one browser. An old link opens the one it names, and goes on from there. */
function browser(first: Record<string, string>, second: Record<string, string>, third: Record<string, string> = {}) {
  const [michael, studio, now] = [box(first), box(second), box(third)]
  const fromStudio = (ask: (q: string) => boolean = never, hash = '', from = 'https://example.com/') =>
    receive(pack(studio, take(FIRST, hash, from, studio, ask)), `${SECOND.from}/`, now, ask)
  return { studio, now, fromStudio, fromMichael: (ask?: (q: string) => boolean, hash = '') => fromStudio(ask, pack(michael, hash), `${FIRST.from}/`) }
}

it('brings the newer progress of a player who moved long ago', () => {
  const b = browser(save('old'), { ...save('newer'), 'parallax.moved': '1' })
  b.fromMichael()
  expect(waiting(b.now)).toBe('newer')
})

it('brings the save of a player who never moved', () => {
  const b = browser(save('{"name":"Zoë"}'), {})
  b.fromMichael()
  expect(waiting(b.now)).toBe('{"name":"Zoë"}')
})

it('asks which to keep when both old addresses have a save, and brings the other too', () => {
  for (const yes of [true, false]) {
    const b = browser(save('first'), save('second'))
    const ask = vi.fn(() => yes)
    b.fromMichael(ask)
    expect(ask.mock.calls).toEqual([[FIRST.replace]])
    settle(b.now, { all: true })
    expect([b.now.getItem('parallax.save'), ...others(b.now)]).toEqual(yes ? ['first', 'second'] : ['second', 'first'])
  }
})

it('touches no save at the new address until the game does', () => {
  const b = browser({}, save('old'), save('here'))
  b.fromStudio()
  expect(b.now.getItem('parallax.save')).toBe('here')
  expect(waiting(b.now)).toBe('old')
})

it('loses neither save, whichever is played', () => {
  const start = { ...save('here'), 'parallax.save.free': 'free play here', 'stay-put-account': '{"user":"ada","saves":{"1":{}}}' }
  const old = browser({}, save('old'), start)
  old.fromStudio()
  settle(old.now, { all: true })
  expect([old.now.getItem('parallax.save'), others(old.now), old.now.getItem('parallax.save.free')]).toEqual(['old', ['here'], null])
  // An account that held the one that was here asks before it takes the other.
  expect(JSON.parse(old.now.getItem('stay-put-account')!)).toEqual({ user: 'ada' })

  const here = browser({}, save('old'), start)
  here.fromStudio()
  settle(here.now)
  expect(here.now.all()).toEqual({ ...start, 'parallax.save.others': '["old"]', 'parallax.renamed': '1' })
})

it('takes saves only once', () => {
  const b = browser(save('old'), {})
  b.fromMichael()
  settle(b.now, { all: true })
  b.fromMichael()
  b.fromStudio()
  expect(waiting(b.now)).toBeUndefined()
})

it('brings everything the game keeps, and nothing else', () => {
  const kept = { ...save('a'), 'parallax.save.free': 'b', 'parallax.full-rate': '1', uncounted: '1' }
  const b = browser({}, { ...kept, 'parallax.window': 'me', 'parallax.save.dev': 'preview', 'parallax.moved': '1', parallaxes: 'x', 'stay-put-account': '{}' })
  b.fromStudio()
  settle(b.now, { all: true })
  expect(b.now.all()).toEqual({ ...kept, 'parallax.renamed': '1' })
  expect(b.studio.getItem('parallax.save')).toBe('a')
})

it('never counts someone who turned that off, from the first page on', () => {
  const b = browser({}, { ...save('old'), uncounted: '1' }, save('here'))
  b.fromStudio()
  expect(b.now.getItem('uncounted')).toBe('1')
})

it('keeps the end of the link', () => {
  expect(browser(save('a'), {}).fromMichael(never, '#credits')).toBe('#credits')
  expect(browser({}, {}).fromStudio(never, '#credits')).toBe('#credits')
})

it('takes saves from the old address only', () => {
  const link = pack(box(save('theirs')))
  for (const from of ['https://example.com/', 'https://www.michaeldrotar.com/', 'https://parallax.stayputgames.com.example.com/']) {
    const now = box()
    expect(receive(link, from, now, never)).toBe('')
    expect(now.all()).toEqual({})
  }
  for (const forged of [link, `#moved=x${link}`]) {
    const b = browser({}, {})
    expect(b.fromStudio(never, forged)).toBe('')
    expect(b.now.all()).toEqual({})
  }
})

it('asks the player when the browser hides where a link came from', () => {
  for (const yes of [true, false]) {
    const now = box()
    const ask = vi.fn(() => yes)
    receive(pack(box(save('a'))), '', now, ask)
    expect(ask.mock.calls).toEqual([[SECOND.trust]])
    expect(waiting(now)).toBe(yes ? 'a' : undefined)
  }
})

it('ignores a broken link', () => {
  const now = box()
  expect(receive('#moved=broken#credits', `${SECOND.from}/`, now, never)).toBe('#credits')
  expect(now.all()).toEqual({})
})

it('asks the old address until it has answered', () => {
  const now = box(save('played on meanwhile'))
  expect(wanted(now)).toBe(true)
  hear(pack(box(save('old'))), now)
  expect([wanted(now), waiting(now)]).toEqual([false, 'old'])
  const none = box()
  hear(pack(box()), none)
  expect([wanted(none), waiting(none)]).toEqual([false, undefined])
  // An older link can still bring a save after that.
  receive(pack(box(save('older'))), `${SECOND.from}/`, none, never)
  expect(waiting(none)).toBe('older')
})
