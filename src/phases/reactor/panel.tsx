import { useState } from 'preact/hooks'
import { mult, num, pct } from '../../core/format'
import { rgbCss } from '../../gfx/gfx'
import { app, redraw, useLive } from '../../ui/app'
import { Key } from '../../ui/key'
import { Button, RingKeys, Section, Slider } from '../../ui/kit'
import { useRing } from '../../ui/ring'
import { earning, type Page } from '../page'
import {
  MODS, MOD_IDS, across, bestDrive, contained, driveOf, governed, ifLevelled, ifPlaced, ifSwapped, known, levelCost, levelUp, power, reactorEngine, slots, survey, yieldAt,
  type Mod, type ReactorState,
} from './engine'
import './panel.css'

const OUTER = 138
const INNER = 94
const MID = 117

const state = () => app.game.engine(5)!.l as ReactorState
const changed = (note: number) => {
  app.sound.note(note, { vol: 0.35 })
  app.game.touch()
  redraw()
}

export const REACTOR: Page[] = [
  { id: 'ring', name: 'Ring', view: Ring },
  { id: 'drive', name: 'Drive', view: Drive },
  { id: 'levels', name: 'Strengthen', view: Levels, on: earning, ready: (g) => known(g).some((m) => state().ring.slice(0, slots(g)).includes(m) && state().flux >= levelCost(g, state(), m)) },
]

function Ring() {
  useLive(4)
  const g = app.game
  const l = state()
  const n = slots(g)
  /** The segment that is about to trade places with another. */
  const [from, setFrom] = useState(-1)
  const r = survey(g, l)
  const drive = driveOf(g, l, r)
  const have = known(g)
  const top = Math.max(...r.worth)
  const mod = (i: number): Mod => l.ring[i] ?? 'paddle'
  const swap = from >= 0
  const trade = (i: number) => {
    if (i !== from) {
      ;[l.ring[from], l.ring[i]] = [mod(i), mod(from)]
      changed(4)
    }
    setFrom(-1)
  }
  const { at, open, put, marked } = useRing<Mod>('reactor', n, have, mod, (i, m) => {
    l.ring[i] = m
    changed(MOD_IDS.indexOf(m) + 2)
  }, (e, at) => {
    if (swap && /^(Digit|Numpad\d|Arrow(Up|Down))/.test(e.code)) return true
    if (e.code !== 'KeyX' && !(swap && e.code === 'Enter')) return false
    if (swap) trade(at)
    else setFrom(at)
    return true
  })
  const tap = (i: number) => {
    if (swap) trade(i)
    open(i)
  }

  const w = 360 / n
  return (
    <>
      <div class="ring-top">
        <svg class="reactor-ring" viewBox="-141 -141 282 282" role="group" aria-label="The ring">
          {Array.from({ length: n }, (_, i) => {
            const m = mod(i)
            const mid = i * w - 90
            const [x, y] = polar(mid, MID)
            const k = swap && i !== from ? ifSwapped(g, l, from, i) : 0
            return (
              <g
                key={i} role="button" style={{ '--c': rgbCss(MODS[m].color) }}
                class={`reactor-seg ${at === i ? 'on' : ''} ${from === i ? 'from' : ''}`}
                aria-label={`Segment ${i + 1}, ${MODS[m].name}`} aria-pressed={at === i} onClick={() => tap(i)}
              >
                <path class="reactor-hit" d={wedge(mid - w / 2, mid + w / 2, INNER - 22, OUTER + 2)} />
                <path class="reactor-cell" d={wedge(mid - w / 2 + 1.1, mid + w / 2 - 1.1, INNER, OUTER)} />
                <path class="reactor-worth" d={wedge(mid - w / 2 + 2, mid + w / 2 - 2, INNER - 5 - 12 * (r.worth[i] / top), INNER - 4)} />
                {k ? (
                  <text class={`reactor-swap ${tone(k)}`} x={x} y={y}>{mult(k)}</text>
                ) : (
                  <g transform={`translate(${x} ${y})`}><Glyph m={m} /></g>
                )}
              </g>
            )
          })}
          {l.ring.slice(0, n).map((m, i) => {
            if (m !== 'resonator') return null
            const [x0, y0] = polar(i * w - 90, 70)
            const [x1, y1] = polar(across(i, n) * w - 90, 70)
            return <path key={i} class="reactor-echo" d={`M${x0} ${y0}L${x1} ${y1}`} />
          })}
          <g class="reactor-hub">
            <circle r="55" />
            <text y="-25">{g.free ? 'output' : 'energy'}</text>
            <text class="reactor-big" y="-3">{mult(yieldAt(r, drive))}</text>
            <text y="21">{pct(contained(r, drive))} held in</text>
          </g>
        </svg>
        <RingKeys of="segments" />
      </div>

      <Section title={swap ? 'Choose a segment to swap with' : `Segment ${at + 1} of ${n} holds`} aside={<Button kind="quiet" onClick={() => setFrom(swap ? -1 : at)}>{swap ? 'Cancel' : <>Swap <Key k="X" pad="left" /></>}</Button>}>
        {!swap && (
          <div class="ring-pick">
            {have.map((m, key) => {
              const same = mod(at) === m
              const k = same ? 1 : ifPlaced(g, l, at, m)
              return (
                <button key={m} type="button" class={`btn ${same ? 'main' : ''} ${marked === m ? 'ring-mark' : ''}`} aria-pressed={same} style={{ '--c': rgbCss(MODS[m].color) }} onClick={() => put(m)}>
                  <svg viewBox="-14 -14 28 28" aria-hidden="true"><Glyph m={m} /></svg>
                  <span class="grow"><b>{MODS[m].name} <kbd>{key + 1}</kbd></b><small>{MODS[m].text}</small></span>
                  {!same && <em class={tone(k) || 'note'}>{mult(k)}</em>}
                </button>
              )
            })}
          </div>
        )}
        {!swap && <p class="ring-say">{MODS[mod(at)].text}</p>}
        {!swap && <p class="note">Move modules for free. The numbers compare each layout at its best drive setting.{have.length < MOD_IDS.length && !g.free ? ' Look to the stars for more modules.' : ''}</p>}
      </Section>
    </>
  )
}

/** How fast it all runs. */
function Drive() {
  useLive(4)
  const g = app.game
  const l = state()
  const r = survey(g, l)
  const drive = driveOf(g, l, r)
  const out = yieldAt(r, drive)
  const peak = yieldAt(r, bestDrive(r))
  const gov = governed(g, l)
  return (
    <Section title="Drive" aside={`${pct(drive)}`}>
      <Curve at={drive} f={(d) => yieldAt(r, d) / peak} held={(d) => contained(r, d)} />
      <div class="reactor-slide">
        <Slider label="Drive" value={drive} onInput={(v) => { l.drive = v; l.gov = false; g.touch(); redraw() }} />
      </div>
      <p class="note">
        {gov ? 'The governor holds the drive at its best.' : out > peak * 0.995 ? <span class="good">Peak output for this ring.</span> : <>Higher drive speeds up the balls. The dotted line shows how many stay in. <b class="good">{mult(peak / Math.max(out, peak * 1e-3))}</b> output at the peak.</>}
      </p>
      {g.has('r.governor') && (
        <Button onClick={() => { l.drive = drive; l.gov = !l.gov; changed(3) }}>{gov ? 'Set drive by hand' : 'Use governor'}</Button>
      )}
    </Section>
  )
}

function Levels() {
  useLive(4)
  const g = app.game
  const l = state()
  const n = slots(g)
  return (
    <Section title="Strengthen" aside={`${num(l.flux)} flux, ${num(reactorEngine.material!.rate(g, l) * g.pace())}/s`}>
      <div class="reactor-levels">
        {known(g).map((m) => {
          const lv = l.level[m] ?? 0
          const used = l.ring.slice(0, n).includes(m)
          const cost = levelCost(g, l, m)
          return (
            <div key={m} class={`reactor-level ${used ? '' : 'idle'}`} style={{ '--c': rgbCss(MODS[m].color) }}>
              <svg viewBox="-14 -14 28 28" aria-hidden="true"><Glyph m={m} /></svg>
              <div class="grow">
                <span>{MODS[m].name} <small>level {lv}</small></span>
                <small>{mult(power(lv))} {MODS[m].level}</small>
              </div>
              <Button repeat disabled={l.flux < cost} label={`Strengthen ${MODS[m].name}`} onClick={() => levelUp(g, l, m) && changed(lv % 8)}>
                <span class="price">{num(cost)}</span>
                <small>{used ? <span class="good">{mult3(ifLevelled(g, l, m))}</span> : 'not in use'}</small>
              </Button>
            </div>
          )
        })}
      </div>
    </Section>
  )
}

const tone = (k: number) => (k > 1.004 ? 'good' : k < 0.996 ? 'bad' : '')
/** One level is a few percent, so show enough digits to compare. */
const mult3 = (k: number) => '×' + k.toFixed(3)

const polar = (deg: number, r: number) => [Math.cos((deg * Math.PI) / 180) * r, Math.sin((deg * Math.PI) / 180) * r].map((v) => +v.toFixed(2))
function wedge(a: number, b: number, r0: number, r1: number) {
  const [x0, y0] = polar(a, r1)
  const [x1, y1] = polar(b, r1)
  const [x2, y2] = polar(b, r0)
  const [x3, y3] = polar(a, r0)
  return `M${x0} ${y0}A${r1} ${r1} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 0 0 ${x3} ${y3}Z`
}

/** Energy against drive, with the present setting on it. */
function Curve({ at, f, held }: { at: number; f: (d: number) => number; held: (d: number) => number }) {
  const W = 300
  const H = 64
  const y = (v: number) => +(H - 4 - v * (H - 14)).toFixed(1)
  const N = 48
  const pts = Array.from({ length: N + 1 }, (_, i) => `${((i / N) * W).toFixed(1)} ${y(f(i / N))}`)
  const keep = Array.from({ length: N + 1 }, (_, i) => `${((i / N) * W).toFixed(1)} ${y(held(i / N))}`)
  return (
    <svg class="reactor-curve" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Energy at each drive setting">
      <path class="fill" d={`M0 ${H}L${pts.join('L')}L${W} ${H}Z`} />
      <path class="held" d={`M${keep.join('L')}`} />
      <path class="edge" d={`M${pts.join('L')}`} />
      <path class="now" d={`M${at * W} ${H}V${y(f(at))}`} />
      <path class="dot" d={`M${at * W} ${y(f(at))}h.01`} />
    </svg>
  )
}

function Glyph({ m }: { m: Mod }) {
  const d: Record<Mod, string> = {
    paddle: 'M4 -8V8M-7 0h.01',
    accel: 'M-8 -6L-2 0L-8 6M0 -6L6 0L0 6',
    splitter: 'M-8 0H-2L6 -6M-2 0L6 6',
    collector: 'M-8 -7L-3 0L-8 7M8 -7L3 0L8 7M0 0h.01',
    damper: 'M-9 0C-7 -8 -5 -8 -3 0S1 6 3 0S7 -3 9 0',
    capacitor: 'M-9 0H-3M-3 -7V7M3 -7V7M3 0H9',
    resonator: 'M0 0h.01M-4 -5A6.5 6.5 0 0 0 -4 5M4 -5A6.5 6.5 0 0 1 4 5M-8 -8A11 11 0 0 0 -8 8M8 -8A11 11 0 0 1 8 8',
  }
  return <path class={`reactor-glyph ${m}`} d={d[m]} />
}
