import { echo, gain, hiss, hz, Music, noise, place, wave, type Bar, type Tone } from 'stubworks/music'
import { openSound, type Sound as Gate } from 'stubworks/sound'
import { soundBehind } from '../core/device'
import { MOODS } from './moods'

/** All sound is synthesised: soft bells for events, and music that is written as it plays. */
export class Sound extends Music {
  private ctx: AudioContext | null = null
  /** When the game may be heard. */
  private gate?: Gate
  private fx!: GainNode
  private tune!: GainNode
  private hiss!: AudioBuffer
  /** The wave of each instrument that has two partials in tune with each other. */
  private waves!: Record<'bass' | 'pluck', PeriodicWave>
  /** Filters and places that every note of an instrument passes through, by voice and pan. */
  private lines = new Map<string, AudioNode>()
  /** 0 to 1: quieter while something covers the scene that is playing, and silent while it runs ahead. */
  near = 1
  level = 0.7
  music = 0.5

  constructor() { super(MOODS[1]) }

  /** The browser is still waiting for a click or a key before it lets anything be heard. */
  get blocked() {
    return !!this.gate?.blocked
  }

  /** Call it once, when the volumes are known. Without it the game is silent. */
  start() {
    try {
      const c = (this.ctx = new AudioContext())
      const out = c.createDynamicsCompressor()
      this.fx = gain(out, 1)
      this.tune = gain(out, 1)
      // It dies away over 3.2 s, but nobody can hear the end of that, and every second of it costs as much as the first.
      this.hiss = hiss(c, 2.6)
      this.waves = { bass: chord(c, 2, 0.25), pluck: chord(c, 3, 0.18) }
      // The browser levels an echo by its length, so this keeps it as loud as the whole.
      const room = echo(out, this.hiss, 0.5 * Math.sqrt((c.sampleRate * 3.2) / this.hiss.length))
      this.fx.connect(room)
      this.tune.connect(room)
      this.volume(this.level, this.music)
      this.gate = openSound(c, {
        audible: () => this.level + this.music > 0,
        // Out of sight nothing happens, so that only the music could go on.
        background: () => soundBehind() && (!document.hidden || this.music > 0),
      })
      out.connect(this.gate.out).connect(c.destination)
      this.begin(c, { out: this.fx, loud: () => this.level > 0 ? this.near : 0, perform: (bar, at, beat) => this.perform(bar, at, beat) })
    } catch {
      this.ctx = null
    }
  }
  volume(level: number, music: number) {
    this.level = level
    this.music = music
    if (!this.ctx) return
    // Gone within 20 ms, without a click, and back within 0.15 s.
    for (const [{ gain }, to] of [[this.fx, level * 0.5], [this.tune, music * 0.85]] as const) gain.setTargetAtTime(to, this.ctx.currentTime, to ? 0.04 : 0.003)
    this.gate?.follow()
  }

  private perform({ tones }: Bar, at: number, beat: number) {
    // Music plays on through a mute, so that it is there at once when it comes back.
    if (this.music <= 0 && this.level > 0) return
    const pads = tones.filter((t) => t.voice === 'pad')
    if (pads.length) this.pads(pads, at, 4 * beat)
    for (const t of tones) if (t.voice !== 'pad') this.strike(t, at + t.at * beat + Math.random() * 0.012, t.len * beat)
  }

  /** Where the notes of a voice go: through its filter, if it stays as it is, to its place from left to right. */
  private line(voice: Tone['voice'], pan: number, type?: BiquadFilterType, frequency?: number) {
    const key = voice + pan
    let to = this.lines.get(key)
    if (!to) {
      to = place(this.tune, pan)
      if (type) to = this.filter(type, frequency!, to)
      this.lines.set(key, to)
    }
    return to
  }

  private filter(type: BiquadFilterType, frequency: number, to: AudioNode) {
    const f = this.ctx!.createBiquadFilter()
    f.type = type
    f.frequency.value = frequency
    f.connect(to)
    return f
  }

  /** A filter that moves, slowly enough to be worked out once for each block of sound. */
  private sweep(to: AudioNode) {
    const low = this.filter('lowpass', 350, to)
    low.frequency.automationRate = 'k-rate'
    return low
  }

  /** The notes of a chord swell together, so they share what shapes them. */
  private pads(tones: Tone[], t: number, len: number) {
    const end = t + len * 1.5
    const g = gain(this.tune)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.05, t + len * 0.35)
    g.gain.setValueAtTime(0.05, t + len * 0.8)
    g.gain.linearRampToValueAtTime(0, end)
    const low = this.sweep(g)
    low.frequency.setValueAtTime(420, t)
    low.frequency.linearRampToValueAtTime(900 + 700 * this.heat, t + len * 0.5)
    low.frequency.linearRampToValueAtTime(400, end)
    for (const { midi, vel, pan } of tones) {
      const p = place(low, pan)
      wave(gain(p, vel), 'triangle', hz(midi), t, end, -6)
      wave(gain(p, 0.3 * vel), 'sawtooth', hz(midi), t, end, 7)
    }
  }

  private strike({ voice, midi, vel, pan }: Tone, t: number, len: number) {
    /** Rise to `peak`, then fall away so that it is gone by `end`. */
    const shape = (peak: number, attack: number, end: number, to: AudioNode) => {
      const g = gain(to)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(peak * vel, t + attack)
      g.gain.exponentialRampToValueAtTime(0.0001, end)
      return g
    }
    if (voice === 'bass') {
      const end = t + len + 0.25
      const low = this.sweep(shape(0.24, 0.015, end, this.line(voice, pan)))
      low.frequency.setValueAtTime(700, t)
      low.frequency.exponentialRampToValueAtTime(180, t + len + 0.1)
      wave(low, this.waves.bass, hz(midi), t, end)
    } else if (voice === 'pluck') wave(shape(0.085, 0.006, t + 0.9, this.line(voice, pan, 'lowpass', 2600)), this.waves.pluck, hz(midi), t, t + 0.9)
    else if (voice === 'lead') {
      const end = t + len + 0.7
      const g = shape(0.13, 0.03, end, this.line(voice, pan, 'lowpass', 2200))
      const o = wave(gain(g, 0.8), 'triangle', hz(midi), t, end)
      wave(gain(g, 0.2), 'sine', hz(midi) * 2, t, end)
      const depth = this.ctx!.createGain()
      depth.connect(o.detune)
      depth.gain.setValueAtTime(0, t)
      depth.gain.linearRampToValueAtTime(8, t + 0.7)
      wave(depth, 'sine', 5, t, end)
    } else if (voice === 'kick') {
      // It starts so fast that a filter after the swell would soften it.
      wave(this.filter('lowpass', 400, shape(0.3, 0.005, t + 0.32, this.line(voice, pan))), 'sine', hz(midi), t, t + 0.32).frequency.exponentialRampToValueAtTime(40, t + 0.15)
    } else noise(shape(0.05, 0.002, t + 0.07, this.line(voice, pan, 'highpass', 6500)), this.hiss, t, 0.08)
  }
}

/** A triangle wave with one of its harmonics made louder. */
function chord(c: BaseAudioContext, harmonic: number, amp: number) {
  const sines = Float32Array.from({ length: 1024 }, (_, n) => (n ? (8 / (Math.PI * n) ** 2) * Math.sin((n * Math.PI) / 2) : 0))
  sines[harmonic] += amp
  return c.createPeriodicWave(new Float32Array(sines.length), sines, { disableNormalization: true })
}
