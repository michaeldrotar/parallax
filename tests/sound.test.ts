import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MOODS } from '../src/audio/moods'
import { Sound } from '../src/audio/sound'
import { soundBehind } from '../src/core/device'

/** Stands in for the browser's audio: it keeps time and knows whether it runs. */
class Audio {
  state = 'suspended'
  currentTime = 0
  sampleRate = 100
  starts: number[] = []
  /** How many parts it has been built from. */
  parts = 0
  constructor() {
    const node: any = () => new Proxy({ context: audio, connect: (to: unknown) => to, start: (t: number) => this.starts.push(t) }, { get: (o: any, k: string) => (o[k] ??= /^(gain|pan|frequency|detune)$/.test(k) ? node() : () => {}), set: () => true })
    const audio: any = new Proxy(this, { get: (o: any, k: string) => (k in o ? o[k] : k === 'createBuffer' ? () => ({ getChannelData: () => [] }) : k.startsWith('create') ? () => (this.parts++, node()) : undefined) })
    return audio
  }
  async suspend() { this.state = 'suspended' }
  async resume() { this.state = 'running' }
}
let audio: Audio
let page: { hidden: boolean; focused: boolean }
const game = (level = 0.7, music = 0.5) => {
  const s = new Sound()
  s.volume(level, music)
  s.start()
  return s
}
/** The player goes to another window, or to another tab, and time enough passes for the sound to rest. */
const go = (where: 'here' | 'window' | 'tab') => {
  page = { hidden: where === 'tab', focused: where === 'here' }
  window.dispatchEvent(new Event(page.focused ? 'focus' : 'blur'))
  document.dispatchEvent(new Event('visibilitychange'))
  vi.advanceTimersByTime(200)
}
beforeEach(() => {
  vi.useFakeTimers()
  page = { hidden: false, focused: true }
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('document', Object.defineProperties(new EventTarget(), { hidden: { get: () => page.hidden }, hasFocus: { value: () => page.focused } }))
  vi.stubGlobal('AudioContext', class { constructor() { return (audio = new Audio()) } })
})
afterEach(() => {
  soundBehind(false)
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('is heard behind another window only if the player asks for it', () => {
  game()
  go('window')
  expect(audio.state).toBe('suspended')
  go('here')
  expect(audio.state).toBe('running')
  soundBehind(true)
  go('window')
  expect(audio.state).toBe('running')
})

it('stays silent there while everything is muted', () => {
  soundBehind(true)
  const s = game()
  s.volume(0, 0)
  go('window')
  expect(audio.state).toBe('suspended')
})

it('plays on out of sight without a gap, however seldom the browser lets it write', () => {
  soundBehind(true)
  game()
  go('tab')
  for (; audio.currentTime < 120; audio.currentTime++) vi.advanceTimersByTime(1000)
  // The first phase holds a chord through every bar of 4.8 seconds.
  const starts = audio.starts.sort((a, b) => a - b)
  expect(Math.max(...starts.slice(1).map((t, i) => t - starts[i]))).toBeLessThan(4.81)
  expect(starts.at(-1)).toBeGreaterThan(115)
})

it('rests out of sight when there is no music', () => {
  soundBehind(true)
  game(0.7, 0)
  go('tab')
  expect(audio.state).toBe('suspended')
})

it('plays a minute of music with no more parts than it needs', () => {
  let seed = 7
  vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 48271) % 2147483647) / 2147483647)
  game().play(MOODS[8])
  for (; audio.currentTime < 60; audio.currentTime += 0.1) vi.advanceTimersByTime(100)
  expect(audio.starts.length).toBeGreaterThan(100)
  // A fifth more than it needs.
  expect(audio.parts).toBeLessThan(735)
})
