import { mult, num } from '../../core/format'
import { rgbCss } from '../../gfx/gfx'
import { app, redraw, useLive } from '../../ui/app'
import { Button, RingKeys, Section, Stat } from '../../ui/kit'
import { useRing } from '../../ui/ring'
import { earning, type Page } from '../page'
import { ballsInPlay, BEATS, BEAT_IDS, known, levelCost, loopEngine, play, slots, why, worth as worthOf, type Beat, type LoopState } from './engine'
import './panel.css'

const state = () => app.game.engine(4)!.l as LoopState
const levels = (l: LoopState) => Object.values(l.level).reduce((a, b) => a + b, 0)

export const LOOP: Page[] = [
  { id: 'beats', name: 'Beats', view: Beats },
  { id: 'levels', name: 'Strengthen', view: Levels, on: earning, ready: (g) => known(g).some((b) => b !== 'mirror' && state().ring.slice(0, slots(g)).includes(b) && state().tempo >= levelCost(state(), b)) },
]

/** What plays where. */
function Beats() {
  useLive(10)
  const g = app.game
  const l = state()
  const n = slots(g)
  const now = play(g, l)
  const have = known(g)
  const beat = (i: number): Beat => l.ring[i] ?? 'pulse'
  const { at, open, put, marked } = useRing<Beat>('loop', n, have, beat, (i, b) => {
    l.ring[i] = b
    app.sound.note(BEAT_IDS.indexOf(b) + 2, { vol: 0.4 })
    g.touch()
    redraw()
  })
  const sounding = (app.host.scene as { beat?: number } | null)?.beat
  const change = (b: Beat) => {
    const ring = [...l.ring]
    ring[at] = b
    return worthOf(play(g, l, ring).total / Math.max(1e-9, now.total))
  }
  const R = 104
  return (
    <>
      <div class="ring-top loop-ring">
        <svg viewBox="-136 -152 272 288" role="group" aria-label="The loop">
          <circle r={R} class="loop-track" />
          <path d={`M -5 ${-R - 42} h 10 l -5 9 z`} class="loop-start" />
          {Array.from({ length: n }, (_, i) => {
            const a = (i / n) * Math.PI * 2 - Math.PI / 2
            const x = Math.cos(a) * R
            const y = Math.sin(a) * R
            const b = beat(i)
            const r = n > 12 ? 18 : 21
            const color = rgbCss(BEATS[b].color)
            return (
              <g key={i} class={`loop-slot ${at === i ? 'on' : ''} ${sounding === i ? 'now' : ''}`} style={{ '--c': color }} transform={`translate(${x} ${y})`} role="button" aria-pressed={at === i} aria-label={`Beat ${i + 1}, ${BEATS[b].name}, worth ${now.beats[i].toFixed(1)}`} onClick={() => open(i)}>
                {at === i && <circle class="loop-halo" r={r + 6} />}
                <circle class="loop-cell" r={r} />
                <Glyph b={b} />
                <text class="loop-worth" x={-Math.cos(a) * 44} y={-Math.sin(a) * 38}>{worth(now.beats[i])}</text>
              </g>
            )
          })}
          <text class="loop-total" y="-2">{mult(loopEngine.output(g, l))}</text>
          <text class="loop-small" y="20">{g.free ? 'output' : 'energy'}</text>
        </svg>
        <RingKeys of="beats" />
      </div>
      <Section title={`Beat ${at + 1} of ${n} plays`} aside="change in output">
        <div class="ring-pick">
          {have.map((b, key) => {
            const k = change(b)
            const same = beat(at) === b
            return (
              <button key={b} type="button" class={`btn ${same ? 'main' : ''} ${marked === b ? 'ring-mark' : ''}`} aria-pressed={same} onClick={() => put(b)}>
                <Icon b={b} size={26} />
                <span class="grow"><b>{BEATS[b].name} <kbd>{key + 1}</kbd></b><small>{why(g, l, at, b)}</small></span>
                {!same && <em class={k > 1.005 ? 'good' : k < 0.995 ? 'bad' : 'note'}>{mult(k)}</em>}
              </button>
            )
          })}
        </div>
        <p class="ring-say">{why(g, l, at, beat(at))}</p>
        <p class="note">Each hit plays the next beat, clockwise from the arrow. The numbers show what each beat is worth.{have.length < BEAT_IDS.length && !g.free ? ' Look to the stars for more beats, and more to play on them.' : ''}</p>
      </Section>
    </>
  )
}

function Levels() {
  useLive(4)
  const g = app.game
  const l = state()
  const n = slots(g)
  const total = play(g, l).total
  /** What one more level would do for the ring as it stands. */
  const stronger = (b: Beat) => worthOf(play(g, { ...l, level: { ...l.level, [b]: (l.level[b] ?? 0) + 1 } }).total / Math.max(1e-9, total))
  return (
    <>
      <Section title={`${num(l.tempo)} tempo`} aside={`${num(loopEngine.material!.rate(g, l) * g.pace() * 60)} a minute`}>
        <p class="note">Tempo gathers by itself. Spend it to strengthen every beat of one kind.</p>
        {known(g).filter((b) => b !== 'mirror').map((b) => {
          const cost = levelCost(l, b)
          const used = l.ring.slice(0, n).includes(b)
          return (
            <div class="row" key={b}>
              <Icon b={b} size={24} />
              <span class="grow">{BEATS[b].name} <span class="note">{l.level[b] ?? 0}</span></span>
              <span class={used ? 'good' : 'note'}>{used ? mult(stronger(b)) : 'not in the ring'}</span>
              <Button repeat disabled={l.tempo < cost} label={`Strengthen ${BEATS[b].name} for ${num(cost)} tempo`} onClick={() => {
                if (l.tempo < levelCost(l, b)) return
                l.tempo -= levelCost(l, b)
                l.level[b] = (l.level[b] ?? 0) + 1
                g.touch()
                redraw()
              }}><span class="price">{num(cost)}</span></Button>
            </div>
          )
        })}
      </Section>
      <Stat label="Balls in play" value={`${ballsInPlay(g)}`} hint="More balls mean more hits. New ones join over time" />
      <Stat label="Tempo gain" value={`+${Math.round((levels(l) * 0.012) / 0.05 * 100)}%`} hint="Every beat you strengthen adds to this bonus" />
    </>
  )
}

const worth = (v: number) => (v < 0.05 ? '0' : v < 10 ? v.toFixed(1) : num(v))

const Icon = ({ b, size }: { b: Beat; size: number }) => <svg viewBox="-14 -14 28 28" width={size} height={size} aria-hidden="true"><Glyph b={b} /></svg>

function Glyph({ b }: { b: Beat }) {
  const p = { fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const
  const c = rgbCss(BEATS[b].color)
  return (
    <g style={{ color: c }}>
      {b === 'pulse' && <circle r="6" fill={c} />}
      {b === 'quick' && <path d="M-7 -7L0 0L-7 7M1 -7L8 0L1 7" {...p} />}
      {b === 'split' && <path d="M-8 0H-1L7 -7M-1 0L7 7" {...p} />}
      {b === 'charge' && <path d="M2 -9L-5 1H1L-2 9L6 -2H0Z" fill={c} />}
      {b === 'hush' && <path d="M-7 0H7" {...p} />}
      {b === 'echo' && <path d="M-6 0A1 1 0 0 1 -5 0M-3 -5A7 7 0 0 1 -3 5M2 -8A11 11 0 0 1 2 8" {...p} />}
      {b === 'chord' && <path d="M-6 7V-3M0 7V-7M6 7V-3" {...p} />}
      {b === 'mirror' && <path d="M0 -9V9M-4 -5L-9 0L-4 5M4 -5L9 0L4 5" {...p} />}
      {b === 'prism' && <path d="M0 -8L8 6H-8Z" {...p} />}
    </g>
  )
}
