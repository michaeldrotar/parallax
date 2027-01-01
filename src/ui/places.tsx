import { useRef } from 'preact/hooks'
import { pictureOf, PLACES } from '../data/places'
import type { PhaseId } from '../core/types'
import { rgbCss } from '../gfx/gfx'
import { PHASES } from '../scenes/scene'
import { missing } from './achievements'
import { app } from './app'
import { goHome, playFree } from './director'
import * as I from './icons'
import { Button } from './kit'

const { BASE_URL } = import.meta.env

/** The phases that can be played freely, each with a look at what it was. */
export function Places() {
  const g = app.game
  return (
    <>
      <p class="note">Play a phase with everything unlocked. Your own game waits, as if you were away. You earn no energy, but achievements count.</p>
      {g.home && <Button kind="main" onClick={goHome}><I.Back /> Back to {PHASES[g.home.phase].name}</Button>}
      <div class="places">{g.places().map((p) => <Place key={p} p={p} on={g.free && g.s.phase === p} />)}</div>
    </>
  )
}

function Place({ p, on }: { p: PhaseId; on: boolean }) {
  const { art, text } = PLACES[p]
  const left = missing(app.game, p).length
  const clip = useRef<HTMLVideoElement>(null)
  // The picture comes to life under the mouse or the keys.
  const play = () => {
    const at = clip.current
    if (!at || app.game.own.settings.calm) return
    // It may have been out of reach the last time.
    if (at.error) at.load()
    at.play().catch(() => {})
  }
  const stop = () => clip.current?.pause()
  return (
    <button type="button" class="place" aria-pressed={on} style={{ '--c': rgbCss(PHASES[p].tint) }} onClick={() => playFree(p)} onPointerEnter={play} onPointerLeave={stop} onFocus={play} onBlur={stop}>
      <video ref={clip} src={`${BASE_URL}media/${art}.mp4`} poster={BASE_URL + pictureOf(PLACES[p])} preload="none" muted loop playsinline aria-hidden="true" tabindex={-1} />
      <span>
        <b>{PHASES[p].name}</b>
        {text}
        {on ? <em>Playing now</em> : <em>{left ? <>{left} {left === 1 ? 'achievement' : 'achievements'} left</> : <><I.Star /> Every achievement earned</>}</em>}
      </span>
    </button>
  )
}
