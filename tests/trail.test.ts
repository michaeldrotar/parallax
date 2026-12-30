import { expect, it } from 'vitest'
import { Trail } from '../src/scenes/fx'

it('leaves a trail of the same length at any rate', () => {
  const length = (hz: number) => {
    const t = new Trail(24)
    for (let i = 0; i <= hz * 2; i++) t.push(i / hz, 0, 1 / hz)
    return t.pts.at(-1)!.x - t.pts[0].x
  }
  for (const hz of [30, 90, 120, 144, 240]) expect(Math.abs(length(hz) - length(60))).toBeLessThan(0.02)
})
