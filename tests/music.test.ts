import { Composer } from 'stubworks/music'
import { expect, it, vi } from 'vitest'
import { MOODS } from '../src/audio/moods'

it('has music in every phase that stays within hearing and keeps changing', () => {
  let seed = 3
  vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 48271) % 2147483647) / 2147483647)
  for (const [phase, mood] of Object.entries(MOODS)) {
    const composer = new Composer(mood)
    const bars = Array.from({ length: 200 }, () => composer.next(0.5))
    for (const { midi } of bars.flatMap((bar) => bar.tones)) {
      expect(midi, `phase ${phase}`).toBeGreaterThanOrEqual(24)
      expect(midi, `phase ${phase}`).toBeLessThanOrEqual(100)
    }
    for (let i = 0; i < 200; i += 8) expect(new Set(bars.slice(i, i + 8).map((bar) => bar.chord[0])).size, `phase ${phase}`).toBeGreaterThan(1)
  }
  vi.restoreAllMocks()
})
