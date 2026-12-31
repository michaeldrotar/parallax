import { useEffect, useRef } from 'preact/hooks'
import { clock, time } from '../core/format'
import { app, redraw } from './app'
import { toast } from './director'
import * as I from './icons'
import { Key } from './key'

/** Seconds of saved time per second when the hold begins. It doubles with every second held. */
const START = 20
/** Doublings given back when something first comes within reach, so that there is time to let go. Whoever holds on is slowed less and less. */
const CATCH = 3
/** The least time, in seconds, that all of what is saved could be gone in. */
const LEAST = 4
/** Milliseconds a frame may take over it. */
const ROOM = 8

/** Saved time being spent, for as long as a key, finger or button is held. */
let run: { by: string; began: number; held: number; most: number; speed: number; beat: number; finds: number } | null = null

export const hasSaved = () => app.game.auto && (!!run || app.game.s.saved >= 60)

/** `by`: the key that is down, or `pointer`. */
export function hold(by: string) {
  if (run || !hasSaved()) return
  app.game.s.moves++
  run = { by, began: performance.now(), held: 0, most: Math.max(START, app.game.s.saved / LEAST), speed: START, beat: 0, finds: 0 }
  redraw()
}

/** Stop, unless the event is some other key or button being let go of: stars can be lit while time runs. */
export function letGo(e?: Event) {
  if (!run) return
  if (e instanceof KeyboardEvent ? e.code !== run.by : e instanceof PointerEvent && run.by !== 'pointer') return
  const tap = e && performance.now() - run.began < 250
  run = null
  app.host.speed = 1
  if (tap) toast('Hold to speed up time', 'It runs faster the longer you hold.')
  redraw()
}

/** Call every frame. */
export function runSaved(dt: number) {
  if (!run) return
  const g = app.game
  dt = Math.min(dt, 0.1)
  run.held += dt
  run.speed = Math.min(run.most, START * 2 ** run.held)
  app.host.speed = run.speed
  const end = performance.now() + ROOM
  let found = false
  // A slower machine takes longer over it, but comes to the same.
  for (let left = run.speed * dt; left > 1e-6 && g.s.saved > 0 && !found && performance.now() < end; left -= 1800) found = g.spend(Math.min(left, 1800))
  if (found) {
    run.held = Math.max(0, Math.log2(run.speed / START) - CATCH / ++run.finds)
    app.sound.chime(6, 3, 0.35)
    redraw()
  } else if ((run.beat += dt) > 0.2) {
    run.beat = 0
    app.sound.note(Math.round(Math.log2(run.speed)) - 4, { vol: 0.07, dur: 0.5 })
  }
  if (g.s.saved > 0) return
  letGo()
  app.sound.note(2, { vol: 0.4 })
}

/** What is left and how fast it goes, clear of the finger that holds the button. */
export function Rush() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!run) return
    let id = 0
    const draw = () => {
      id = requestAnimationFrame(draw)
      if (!run || !ref.current) return
      ref.current.children[0].textContent = clock(app.game.s.saved)
      ref.current.children[1].textContent = `${time(run.speed).split(' ')[0]} a second`
    }
    draw()
    return () => cancelAnimationFrame(id)
  }, [!!run])
  return run && <div class="rush" ref={ref} aria-hidden="true"><b /><span /></div>
}

export function SavedTime() {
  if (!hasSaved()) return null
  const left = time(app.game.s.saved)
  return (
    <button
      class={`big saved ${run ? 'on' : ''}`} aria-label={`Hold to speed up time, ${left} saved`} title="Hold to speed up time (T)"
      onPointerDown={(e) => e.button === 0 && hold('pointer')} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); hold(e.code) } }}
    >
      <I.Forward /> {innerWidth < 900 ? left.split(' ')[0] : left} <Key k="T" pad="leftTrigger" />
    </button>
  )
}
