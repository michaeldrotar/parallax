import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Sound } from '../src/audio/sound'
import { Game } from '../src/core/game'
import { jump } from '../src/core/jump'
import { fresh } from '../src/core/save'
import type { PhaseId } from '../src/core/types'
import { Gfx } from '../src/gfx/gfx'
import { Host } from '../src/scenes/host'
import type { Pointer } from '../src/scenes/scene'

const [W, H] = [1728, 1117]
/** What the graphics card has been asked to do. */
let asked: { draws: number; shapes: number }
/** What it holds: the bytes of every texture and buffer. */
let held: Map<object, number>

beforeEach(() => {
  asked = { draws: 0, shapes: 0 }
  held = new Map()
  vi.useFakeTimers({ now: 1e12 })
  // The same dice every time.
  let seed = 7
  vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 48271) % 2147483647) / 2147483647)
  vi.stubGlobal('innerWidth', W)
  vi.stubGlobal('innerHeight', H)
  vi.stubGlobal('devicePixelRatio', 2)
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('document', Object.assign(new EventTarget(), { fonts: new EventTarget() }))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** A canvas that counts instead of drawing. */
function canvas() {
  let texture = {}
  let buffer = {}
  const count: Record<string, number | ((...args: any[]) => void)> = {
    drawArrays: () => asked.draws++,
    drawArraysInstanced: (_mode, _first, _corners, shapes) => { asked.draws++; asked.shapes += shapes },
    fillText: () => asked.draws++,
    // Every format stands for the bytes that a pixel of it takes.
    RGBA16F: 8, RGBA32F: 16, R11F_G11F_B10F: 4, RGBA8: 4, RG16F: 4, R16F: 2, RG8: 2, R8: 1,
    bindTexture: (_kind, it) => { texture = it },
    bindBuffer: (_kind, it) => { buffer = it },
    texImage2D: (_kind, _level, format, w, h) => held.set(texture, w * h * format),
    bufferData: (_kind, data) => held.set(buffer, data.byteLength ?? data),
    deleteTexture: (it) => held.delete(it),
    deleteBuffer: (it) => held.delete(it),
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

/** Goes through all phases, over and over. Tells how many megabytes are held in each, with the two canvases. */
function* tour() {
  const views = [canvas(), canvas()]
  const host = new Host(new Game(), new Gfx(views[0], views[1]), new Sound())
  host.free = { left: 0, top: 0, right: W, bottom: H }
  for (;;) for (let phase = 1; phase <= 10; phase++) {
    host.game.become({ ...fresh(), phase: phase as PhaseId, phaseTau: 3600 })
    host.go(phase as PhaseId, true)
    for (let i = 0; i < 30; i++) host.frame(1 / 60)
    const bytes = [...held.values(), ...views.map((v) => v.width * v.height * 4)].reduce((a, b) => a + b)
    yield bytes / 2 ** 20
  }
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

it('holds no more than it needs, and lets go of what a phase leaves behind', () => {
  const sizes = tour()
  const round = () => Array.from({ length: 10 }, () => sizes.next().value as number)
  const [first, second] = [round(), round()]
  expect(Math.max(...first, ...second)).toBeLessThan(110)
  expect(second.at(-1)).toBe(first.at(-1))
})
