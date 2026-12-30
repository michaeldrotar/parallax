import { afterEach, expect, it, vi } from 'vitest'
import { encode, fresh } from '../src/core/save'

/** The choices as they load on this device. */
async function device(box = new Map<string, string>()) {
  vi.resetModules()
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) })
  return { ...(await import('../src/core/device')), box }
}
afterEach(() => vi.unstubAllGlobals())

it.each(['fullRate', 'limitBehind', 'soundBehind'] as const)('remembers %s on this device, but not in a save', async (name) => {
  const d = await device()
  expect(d[name]()).toBe(false)
  const before = encode(fresh(0))
  d[name](true)
  expect(encode(fresh(0))).toBe(before)
  expect((await device(d.box))[name]()).toBe(true)
  expect((await device())[name]()).toBe(false)
})
