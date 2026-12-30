import { afterEach, expect, it, vi } from 'vitest'
import { encode, fresh } from '../src/core/save'
import { Trail } from '../src/scenes/fx'

/** The page as it loads on this device, on a screen whose frames come when the test says. */
async function device(box = new Map<string, string>()) {
  let next: ((now: number) => void) | null = null
  let now = 0
  vi.resetModules()
  vi.stubGlobal('requestAnimationFrame', (f: (now: number) => void) => ((next = f), 1))
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) })
  const focus = { on: true }
  vi.stubGlobal('document', { hasFocus: () => focus.on })
  const pace = await import('../src/ui/pace')
  const drawn: number[] = []
  pace.paced((t) => drawn.push(t))
  /** One second on a screen of `hz`, whose frames are up to half a millisecond off. */
  const second = (hz: number) => {
    const from = drawn.length
    for (let i = 0; i < hz; i++) {
      const f = next!
      f(now + (i % 3) / 4)
      now += 1000 / hz
    }
    return drawn.length - from
  }
  return { ...(await import('../src/core/device')), second, drawn, box, focus }
}
afterEach(() => vi.unstubAllGlobals())

it('draws every frame of a 60 Hz screen, and every other one at 120', async () => {
  const d = await device()
  expect(d.second(60)).toBe(60)
  expect(d.second(120)).toBe(60)
  const gaps = d.drawn.slice(61).map((t, i) => t - d.drawn[60 + i])
  expect(Math.max(...gaps)).toBeLessThan(18)
  expect(Math.min(...gaps)).toBeGreaterThan(15)
})

it('draws every frame there is as soon as the player asks for it, until they change their mind', async () => {
  const d = await device()
  expect(d.second(120)).toBe(60)
  d.fullRate(true)
  expect(d.second(120)).toBe(120)
  expect(d.second(144)).toBe(144)
  d.fullRate(false)
  expect(d.second(120)).toBe(60)
})

it('draws 30 a second behind another window if the player asks for it, and not only then', async () => {
  const d = await device()
  d.focus.on = false
  expect(d.second(60)).toBe(60)
  d.limitBehind(true)
  for (const hz of [60, 120, 240]) expect(d.second(hz)).toBeLessThan(36)
  d.fullRate(true)
  expect(d.second(120)).toBe(30)
  d.focus.on = true
  expect(d.second(120)).toBe(120)
})

it.each(['fullRate', 'limitBehind', 'soundBehind'] as const)('remembers %s on this device, but not in a save', async (name) => {
  const d = await device()
  expect(d[name]()).toBe(false)
  const before = encode(fresh(0))
  d[name](true)
  expect(encode(fresh(0))).toBe(before)
  expect((await device(d.box))[name]()).toBe(true)
  expect((await device())[name]()).toBe(false)
})

it('leaves a trail of the same length at any rate', () => {
  const length = (hz: number) => {
    const t = new Trail(24)
    for (let i = 0; i <= hz * 2; i++) t.push(i / hz, 0, 1 / hz)
    return t.pts.at(-1)!.x - t.pts[0].x
  }
  for (const hz of [30, 90, 120, 144, 240]) expect(Math.abs(length(hz) - length(60))).toBeLessThan(0.02)
})
