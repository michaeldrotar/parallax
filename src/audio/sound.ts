import { soundBehind } from '../core/device'
import { Composer, MOODS, type Bar, type Tone } from './compose'

/** All sound is synthesised: soft bells for events, and music that is written as it plays. */
const SCALES: Record<number, number[]> = {
  1: [0, 7, 12, 14, 19],
  2: [0, 2, 4, 7, 9],
  3: [0, 2, 4, 7, 9],
  4: [0, 2, 5, 7, 9],
  5: [0, 3, 5, 7, 10],
  6: [0, 2, 4, 7, 11],
  7: [0, 2, 4, 7, 9],
  8: [0, 3, 5, 7, 10],
  9: [0, 2, 4, 6, 9],
  10: [0, 1, 5, 7, 8],
}

export interface NoteOpts { vol?: number; dur?: number; type?: OscillatorType; pan?: number; delay?: number }

export class Sound {
  private ctx: AudioContext | null = null
  private out!: GainNode
  private fx!: GainNode
  private tune!: GainNode
  private wet!: GainNode
  private hiss!: AudioBuffer
  /** The wave of each instrument that has two partials in tune with each other. */
  private waves!: Record<'bass' | 'pluck', PeriodicWave>
  /** Filters and places that every note of an instrument passes through, by voice and pan. */
  private lines = new Map<string, AudioNode>()
  private composer: Composer | null = null
  private bars: { at: number; bar: Bar }[] = []
  private nextBar = 0
  private step = 0
  private phase = 1
  /** How lively the scene is, 0 to 1. The music follows. */
  heat = 0.4
  private last = new Map<string, number>()
  /** The player is elsewhere, and should hear nothing. */
  private away = false
  /** When it was last told to go on, which takes it a moment. */
  private woken = -Infinity
  level = 0.7
  music = 0.5

  /** The browser is still waiting for a click or a key before it lets anything be heard. */
  get blocked() {
    return performance.now() - this.woken > 300 && this.ctx?.state === 'suspended' && !this.away && this.level + this.music > 0
  }

  /** Browsers may only allow sound after a gesture. Safe to call at any time. */
  unlock() {
    // Not every browser says so when the player comes back.
    if (this.away && !document.hidden && document.hasFocus()) this.attend(true)
    if (this.ctx) return void (this.ctx.state === 'suspended' && !this.away && this.level + this.music > 0 && this.ctx.resume())
    try {
      const c = (this.ctx = new AudioContext())
      this.out = c.createGain()
      const limit = c.createDynamicsCompressor()
      this.out.connect(limit).connect(c.destination)
      this.fx = c.createGain()
      this.fx.connect(this.out)
      this.tune = c.createGain()
      this.tune.connect(this.out)
      const rev = c.createConvolver()
      // It dies away over 3.2 s, but nobody can hear the end of that, and every second of it costs as much as the first.
      const len = c.sampleRate * 3.2
      const buf = c.createBuffer(2, c.sampleRate * 2.6, c.sampleRate)
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch)
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2
      }
      rev.buffer = buf
      this.hiss = buf
      this.waves = { bass: chord(c, 2, 0.25), pluck: chord(c, 3, 0.18) }
      this.wet = c.createGain()
      // The browser levels an echo by its length, so this keeps it as loud as the whole.
      this.wet.gain.value = 0.5 * Math.sqrt(len / buf.length)
      this.fx.connect(this.wet).connect(rev).connect(this.out)
      this.tune.connect(this.wet)
      this.volume(this.level, this.music)
      this.play(this.phase)
      setInterval(() => this.write(), 100)
      if (this.away) c.suspend()
    } catch {
      this.ctx = null
    }
  }
  volume(level: number, music: number) {
    const silent = this.level + this.music <= 0
    this.level = level
    this.music = music
    if (!this.ctx) return
    // Gone within 20 ms, without a click, and back within 0.15 s. When nothing is to be heard, neither is the echo.
    for (const [{ gain }, to] of [[this.fx, level * 0.5], [this.tune, music * 0.85], [this.out, level + music > 0 ? 1 : 0]] as const) gain.setTargetAtTime(to, this.ctx.currentTime, to ? 0.04 : 0.003)
    // Once the echo has died away unheard, silence need not be worked out.
    if (level + music > 0) silent && !this.away && this.wake()
    else setTimeout(() => this.level + this.music > 0 || this.ctx?.suspend(), 2000)
  }
  /** Whether the player is here or in another window. Out of sight nothing happens, so that only the music could go on. */
  attend(here: boolean) {
    this.away = document.hidden ? !soundBehind() || this.music <= 0 : !here && !soundBehind()
    if (this.away) this.ctx?.suspend()
    else if (this.level + this.music > 0) this.wake()
    // The next chance may be a second away.
    if (this.ctx) this.write()
  }
  private wake() {
    this.woken = performance.now()
    this.ctx?.resume()
  }

  /** Change to a phase's music, from the next bar. */
  play(phase: number) {
    if (this.composer?.phase === phase) return
    this.phase = phase
    this.heat = 0.4
    if (this.ctx) this.composer = new Composer(phase)
  }

  /** Keep a little more written than has been heard. */
  private write() {
    const c = this.ctx!
    if (c.state !== 'running' || !this.composer) return
    if (this.nextBar < c.currentTime) this.nextBar = c.currentTime + 0.15
    // Out of sight, browsers may let this run only once a second.
    while (this.nextBar < c.currentTime + (document.hidden ? 2.5 : 0.6)) {
      this.composer.heat = this.heat
      const bar = this.composer.next()
      const beat = 60 / bar.bpm
      this.bars = [...this.bars.slice(-2), { at: this.nextBar, bar }]
      // Music plays on through a mute, so that it is there at once when it comes back.
      if (this.music > 0 || this.level <= 0) {
        const pads = bar.tones.filter((t) => t.voice === 'pad')
        if (pads.length) this.pads(pads, this.nextBar, 4 * beat)
        for (const t of bar.tones) if (t.voice !== 'pad') this.perform(t, this.nextBar + t.at * beat + Math.random() * 0.012, t.len * beat)
      }
      this.nextBar += 4 * beat
    }
  }

  /** Where the notes of a voice go: through its filter, if it stays as it is, to its place from left to right. */
  private line(voice: Tone['voice'], pan: number, type?: BiquadFilterType, frequency?: number) {
    const key = voice + pan
    let to = this.lines.get(key)
    if (!to) {
      to = this.place(pan, this.tune)
      if (type) to = this.filter(type, frequency!, to)
      this.lines.set(key, to)
    }
    return to
  }

  /** Somewhere from left, −1, to right, 1. */
  private place(pan: number, to: AudioNode): AudioNode {
    const p = this.ctx!.createStereoPanner()
    p.pan.value = pan
    p.connect(to)
    return p
  }

  private osc(wave: OscillatorType | PeriodicWave, frequency: number, start: number, stop: number, to: AudioNode, detune = 0) {
    const o = this.ctx!.createOscillator()
    if (typeof wave === 'string') o.type = wave as OscillatorType
    else o.setPeriodicWave(wave)
    o.frequency.value = frequency
    o.detune.value = detune
    o.connect(to)
    o.start(start)
    o.stop(stop)
    return o
  }

  private gain(value: number, to: AudioNode) {
    const g = this.ctx!.createGain()
    g.gain.value = value
    g.connect(to)
    return g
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
    const g = this.gain(0, this.tune)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.05, t + len * 0.35)
    g.gain.setValueAtTime(0.05, t + len * 0.8)
    g.gain.linearRampToValueAtTime(0, end)
    const low = this.sweep(g)
    low.frequency.setValueAtTime(420, t)
    low.frequency.linearRampToValueAtTime(900 + 700 * this.heat, t + len * 0.5)
    low.frequency.linearRampToValueAtTime(400, end)
    for (const { midi, vel, pan } of tones) {
      const p = this.place(pan, low)
      this.osc('triangle', hz(midi), t, end, this.gain(vel, p), -6)
      this.osc('sawtooth', hz(midi), t, end, this.gain(0.3 * vel, p), 7)
    }
  }

  private perform({ voice, midi, vel, pan }: Tone, t: number, len: number) {
    /** Rise to `peak`, then fall away so that it is gone by `end`. */
    const shape = (peak: number, attack: number, end: number, to: AudioNode) => {
      const g = this.gain(0, to)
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
      this.osc(this.waves.bass, hz(midi), t, end, low)
    } else if (voice === 'pluck') this.osc(this.waves.pluck, hz(midi), t, t + 0.9, shape(0.085, 0.006, t + 0.9, this.line(voice, pan, 'lowpass', 2600)))
    else if (voice === 'lead') {
      const end = t + len + 0.7
      const g = shape(0.13, 0.03, end, this.line(voice, pan, 'lowpass', 2200))
      const o = this.osc('triangle', hz(midi), t, end, this.gain(0.8, g))
      this.osc('sine', hz(midi) * 2, t, end, this.gain(0.2, g))
      const depth = this.ctx!.createGain()
      depth.connect(o.detune)
      depth.gain.setValueAtTime(0, t)
      depth.gain.linearRampToValueAtTime(8, t + 0.7)
      this.osc('sine', 5, t, end, depth)
    } else if (voice === 'kick') {
      // It starts so fast that a filter after the swell would soften it.
      this.osc('sine', hz(midi), t, t + 0.32, this.filter('lowpass', 400, shape(0.3, 0.005, t + 0.32, this.line(voice, pan)))).frequency.exponentialRampToValueAtTime(40, t + 0.15)
    } else {
      const n = this.ctx!.createBufferSource()
      n.buffer = this.hiss
      n.connect(shape(0.05, 0.002, t + 0.07, this.line(voice, pan, 'highpass', 6500)))
      n.start(t, 0, 0.08)
    }
  }

  /** The next note of a tune that follows the music's chords, so that a rally plays a melody. */
  reply(mine: boolean, lift = 0, o: NoteOpts = {}) {
    const now = this.ctx?.currentTime ?? 0
    const chord = this.bars.findLast((b) => b.at <= now)?.bar.chord
    if (!chord) return this.note(mine ? 0 : 3, o)
    const i = TURNS[this.step++ % TURNS.length] + lift
    this.tone(chord[i % 3] + 12 * (1 + Math.floor(i / 3)) + (mine ? 0 : 12), o.vol ?? 0.5, o.dur ?? 1.6, o.type ?? 'sine', o.pan ?? 0, 0)
  }

  /** A bell on the phase's scale. Any integer `degree` works; higher is higher. */
  /** 0 to 1: quieter while something covers the scene that is playing, and silent while it runs ahead. */
  near = 1
  note(degree: number, { vol = 0.5, dur = 1.6, type = 'sine', pan = 0, delay = 0 }: NoteOpts = {}) {
    const scale = SCALES[this.phase]
    const root = MOODS[this.phase].root + (this.bars.at(-1)?.bar.shift ?? 0)
    const n = scale.length
    const d = Math.round(degree)
    this.tone(root + 12 + 12 * Math.floor(d / n) + scale[((d % n) + n) % n], vol, dur, type, pan, delay)
  }
  private tone(midi: number, vol: number, dur: number, type: OscillatorType, pan: number, delay: number) {
    const c = this.ctx
    vol *= this.near
    if (!c || c.state !== 'running' || this.level <= 0 || vol <= 0) return
    // Do not let dense scenes stack the same pitch into noise.
    const key = `${midi}`
    if (!delay && c.currentTime - (this.last.get(key) ?? -1) < 0.045) return
    this.last.set(key, c.currentTime)
    while (midi > 100) midi -= 12
    const t = c.currentTime + delay
    const g = c.createGain()
    const p = c.createStereoPanner()
    p.pan.value = Math.max(-1, Math.min(1, pan))
    g.connect(p).connect(this.fx)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol * 0.35, t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    for (const [m, a] of [[1, 1], [2.01, 0.28], [3.02, 0.1]] as const) {
      const o = c.createOscillator()
      const og = c.createGain()
      o.type = type
      o.frequency.value = hz(midi) * m
      og.gain.value = a
      o.connect(og).connect(g)
      o.start(t)
      o.stop(t + dur)
    }
  }
  /** Rising arpeggio for something good. */
  chime(from = 5, n = 4, vol = 0.5) {
    for (let i = 0; i < n; i++) this.note(from + i * 2, { vol: vol * (1 - i * 0.1), dur: 2.4, delay: i * 0.09 })
  }
  /** Soft low thud. */
  thud(vol = 0.5) {
    const c = this.ctx
    if (!c || c.state !== 'running' || this.near <= 0) return
    const o = c.createOscillator()
    const g = c.createGain()
    o.frequency.setValueAtTime(110, c.currentTime)
    o.frequency.exponentialRampToValueAtTime(38, c.currentTime + 0.25)
    g.gain.setValueAtTime(vol * 0.8 * this.near, c.currentTime)
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.5)
    o.connect(g).connect(this.fx)
    o.start()
    o.stop(c.currentTime + 0.5)
  }
}
/** The shape of a rally's tune, as steps up the chord. */
const TURNS = [0, 1, 2, 1, 3, 2, 4, 2, 1, 2, 3, 1, 2, 0, 1, 0]
/** A triangle wave with one of its harmonics made louder. */
function chord(c: BaseAudioContext, harmonic: number, amp: number) {
  const sines = Float32Array.from({ length: 1024 }, (_, n) => (n ? (8 / (Math.PI * n) ** 2) * Math.sin((n * Math.PI) / 2) : 0))
  sines[harmonic] += amp
  return c.createPeriodicWave(new Float32Array(sines.length), sines, { disableNormalization: true })
}
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12)
