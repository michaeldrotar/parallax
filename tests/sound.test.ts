import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Sound } from '../src/audio/sound'
import { soundBehind } from '../src/core/device'

/** Stands in for the browser's audio: it keeps time and knows whether it runs. */
class Audio {
  state = 'running'
  currentTime = 0
  sampleRate = 100
  starts: number[] = []
  constructor() {
    const node: any = () => new Proxy({ connect: (to: unknown) => to, start: (t: number) => this.starts.push(t) }, { get: (o: any, k: string) => (o[k] ??= /^(gain|pan|frequency|detune)$/.test(k) ? node() : () => {}), set: () => true })
    return new Proxy(this, { get: (o: any, k: string) => (k in o ? o[k] : k === 'createBuffer' ? () => ({ getChannelData: () => [] }) : k.startsWith('create') ? node : undefined) })
  }
  suspend() { this.state = 'suspended' }
  resume() { this.state = 'running' }
}
let audio: Audio
let page: { hidden: boolean; hasFocus: () => boolean }
const game = (level = 0.7, music = 0.5) => {
  const s = new Sound()
  s.volume(level, music)
  s.attend(true)
  s.unlock()
  return s
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('document', (page = { hidden: false, hasFocus: () => true }))
  vi.stubGlobal('AudioContext', class { constructor() { return (audio = new Audio()) } })
})
afterEach(() => {
  soundBehind(false)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('is heard behind another window only if the player asks for it', () => {
  const s = game()
  s.attend(false)
  expect(audio.state).toBe('suspended')
  s.attend(true)
  expect(audio.state).toBe('running')
  soundBehind(true)
  s.attend(false)
  expect(audio.state).toBe('running')
})

it('is heard again at the next click if the browser never said that the player came back', () => {
  const s = game()
  s.attend(false)
  page.hasFocus = () => false
  s.unlock()
  expect(audio.state).toBe('suspended')
  page.hasFocus = () => true
  s.unlock()
  expect(audio.state).toBe('running')
})

it('stays silent there while everything is muted', () => {
  soundBehind(true)
  const s = game(0, 0)
  vi.advanceTimersByTime(3000)
  s.attend(false)
  expect(audio.state).toBe('suspended')
})

it('plays on out of sight without a gap, however seldom the browser lets it write', () => {
  soundBehind(true)
  const s = game()
  page.hidden = true
  s.attend(false)
  for (; audio.currentTime < 120; audio.currentTime++) vi.advanceTimersByTime(1000)
  // The first phase holds a chord through every bar of 4.8 seconds.
  const starts = audio.starts.sort((a, b) => a - b)
  expect(Math.max(...starts.slice(1).map((t, i) => t - starts[i]))).toBeLessThan(4.81)
  expect(starts.at(-1)).toBeGreaterThan(115)
})

it('rests out of sight when there is no music', () => {
  soundBehind(true)
  const s = game(0.7, 0)
  page.hidden = true
  s.attend(false)
  expect(audio.state).toBe('suspended')
})
