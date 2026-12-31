import { expect, it, vi } from 'vitest'
import { detour, FIRST, pack, SECOND, take } from '../src/moved'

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
    take(SECOND, pack(studio, take(FIRST, hash, from, studio, ask)), `${SECOND.from}/`, now, ask)
  return { studio, now, fromStudio, fromMichael: (ask?: (q: string) => boolean, hash = '') => fromStudio(ask, pack(michael, hash), `${FIRST.from}/`) }
}

it('brings the newer progress of a player who moved long ago', () => {
  const b = browser(save('old'), { ...save('newer'), 'parallax.moved': '1' })
  b.fromMichael()
  expect(b.now.getItem('parallax.save')).toBe('newer')
})

it('brings the save of a player who never moved', () => {
  const b = browser(save('{"name":"Zoë"}'), {})
  b.fromMichael()
  expect(b.now.getItem('parallax.save')).toBe('{"name":"Zoë"}')
})

it('asks which to keep when both old addresses have a save', () => {
  for (const yes of [true, false]) {
    const b = browser(save('first'), save('second'))
    const ask = vi.fn(() => yes)
    b.fromMichael(ask)
    expect(ask.mock.calls).toEqual([[FIRST.replace]])
    expect(b.now.getItem('parallax.save')).toBe(yes ? 'first' : 'second')
  }
})

it('asks before it replaces a save at the new address', () => {
  for (const yes of [true, false]) {
    const b = browser({}, save('old'), { ...save('here'), 'parallax.save.free': 'free play here', 'stay-put-account': '{"user":"ada","saves":{"1":{}}}' })
    const ask = vi.fn(() => yes)
    b.fromStudio(ask)
    expect(ask.mock.calls).toEqual([[SECOND.replace]])
    expect(b.now.getItem('parallax.save')).toBe(yes ? 'old' : 'here')
    expect(b.now.getItem('parallax.save.free')).toBe(yes ? null : 'free play here')
    // An account that held the one that was here asks before it takes the other.
    expect(JSON.parse(b.now.getItem('stay-put-account')!)).toEqual({ user: 'ada', ...(!yes && { saves: { 1: {} } }) })
  }
})

it('takes saves only once', () => {
  const b = browser(save('old'), {})
  b.fromMichael()
  b.now.setItem('parallax.save', 'played on')
  b.fromMichael()
  b.fromStudio()
  expect(b.now.getItem('parallax.save')).toBe('played on')
})

it('brings everything the game keeps, and nothing else', () => {
  const kept = { ...save('a'), 'parallax.save.free': 'b', 'parallax.full-rate': '1', uncounted: '1' }
  const b = browser({}, { ...kept, 'parallax.window': 'me', 'parallax.save.dev': 'preview', 'parallax.moved': '1', parallaxes: 'x', 'stay-put-account': '{}' })
  b.fromStudio()
  expect(b.now.all()).toEqual({ ...kept, 'parallax.renamed': '1' })
  expect(b.studio.getItem('parallax.save')).toBe('a')
})

it('never counts someone who turned that off, whichever save they keep', () => {
  const b = browser({}, { ...save('old'), uncounted: '1' }, save('here'))
  b.fromStudio(() => false)
  expect(b.now.all()).toMatchObject({ ...save('here'), uncounted: '1' })
})

it('keeps the end of the link', () => {
  expect(browser(save('a'), {}).fromMichael(never, '#credits')).toBe('#credits')
  expect(browser({}, {}).fromStudio(never, '#credits')).toBe('#credits')
})

it('takes saves from the old address only', () => {
  const link = pack(box(save('theirs')))
  for (const from of ['https://example.com/', 'https://www.michaeldrotar.com/', 'https://parallax.stayputgames.com.example.com/']) {
    const now = box()
    expect(take(SECOND, link, from, now, never)).toBe('')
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
    take(SECOND, pack(box(save('a'))), '', now, ask)
    expect(ask.mock.calls).toEqual([[SECOND.trust]])
    expect(now.getItem('parallax.save')).toBe(yes ? 'a' : null)
  }
})

it('ignores a broken link', () => {
  const now = box()
  expect(take(SECOND, '#moved=broken#credits', `${SECOND.from}/`, now, never)).toBe('#credits')
  expect(now.all()).toEqual({})
})

it('fetches the save of a player who comes straight to the new address, once', () => {
  const now = box()
  expect(detour('', 'https://www.stayputgames.com/', now)).toBe(true)
  expect(detour('', '', now)).toBe(false)
  take(SECOND, pack(box(save('old'))), `${SECOND.from}/`, now, never)
  expect(now.getItem('parallax.save')).toBe('old')
  expect(detour('', '', now)).toBe(false)
})

it('fetches nothing for a player who has a save here or just came from there', () => {
  expect(detour('', '', box(save('here')))).toBe(false)
  expect(detour('', '', box({ 'parallax.renamed': '1' }))).toBe(false)
  expect(detour('', `${SECOND.from}/`, box())).toBe(false)
  expect(detour('#moved=x', '', box())).toBe(false)
})

it('stays when the browser forgets what it is told', () => {
  expect(detour('', '', { getItem: () => null, setItem: () => {} } as unknown as Storage)).toBe(false)
})
