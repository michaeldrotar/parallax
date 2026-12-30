import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Sound } from '../src/audio/sound'
import { jump } from '../src/core/jump'
import type { PhaseId } from '../src/core/types'
import { Gfx } from '../src/gfx/gfx'
import { Host } from '../src/scenes/host'
import type { Pointer } from '../src/scenes/scene'

const [W, H] = [1728, 1117]
/** What the graphics card has been asked to do. */
let asked: { draws: number; shapes: number }

beforeEach(() => {
  asked = { draws: 0, shapes: 0 }
  vi.useFakeTimers({ now: 1e12 })
  // The same dice every time.
  let seed = 7
  vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 48271) % 2147483647) / 2147483647)
  vi.stubGlobal('innerWidth', W)
  vi.stubGlobal('innerHeight', H)
  vi.stubGlobal('devicePixelRatio', 2)
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('document', { fonts: new EventTarget() })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** A canvas that counts instead of drawing. */
function canvas() {
  const count: Record<string, (...args: number[]) => void> = {
    drawArrays: () => asked.draws++,
    drawArraysInstanced: (_mode, _first, _corners, shapes) => { asked.draws++; asked.shapes += shapes },
    fillText: () => asked.draws++,
  }
  const context = new Proxy({}, { get: (_, name: string) => count[name] ?? (() => ({})), set: () => true })
  return { clientWidth: W, clientHeight: H, style: {}, getContext: () => context } as unknown as HTMLCanvasElement
}

/** A hand that never rests: it sweeps the gas together and lets go every few seconds. */
function sweep(host: Host, t: number) {
  const send = (type: Pointer['type']) => {
    const [sx, sy] = [W * (0.5 + 0.22 * Math.sin(t * 1.3)), H * (0.5 + 0.25 * Math.sin(t * 1.9))]
    host.scene!.pointer!({ type, ...host.gfx.toWorld(sx, sy), sx, sy, held: type !== 'up', touch: false, alt: false })
  }
  if (Math.round(t * 60) % 200 === 0) { send('up'); send('down') }
  send('move')
}

/** The work in a frame, on average over the last two seconds of ten. */
function frame(phase: PhaseId, at: number, play?: typeof sweep) {
  const host = new Host(jump(phase, at), new Gfx(canvas(), canvas()), new Sound())
  host.free = { left: 0, top: 0, right: W, bottom: H }
  host.go(phase)
  for (let i = 0; i < 600; i++) {
    if (i === 480) asked = { draws: 0, shapes: 0 }
    play?.(host, i / 60)
    host.game.tick(1 / 60)
    host.frame(1 / 60)
  }
  return { draws: asked.draws / 120, shapes: asked.shapes / 120 }
}

// The scenes of perf/scenes.js, with a fifth more than they need.
it.each([
  ['The Rally', 3, 0.6, undefined, 18, 190],
  ['The Reactor', 5, 0.6, undefined, 24, 635],
  ['Late Red Giant', 8, 0.9, undefined, 23, 410],
  ['Supernova, played by hand', 9, 0.6, sweep, 25, 2200],
] as const)('draws %s with no more work than it needs', (_name, phase, at, play, draws, shapes) => {
  const work = frame(phase, at, play)
  expect(work.draws).toBeLessThan(draws)
  expect(work.shapes).toBeLessThan(shapes)
})
