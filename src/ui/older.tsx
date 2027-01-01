import { apart } from '../core/apart'
import { begun, deeds, kept, revive } from '../core/save'
import { drop, keep, others, settle, waiting } from '../moved'
import { app, redraw } from './app'
import { Button, Modal } from './kit'
import { ask, describe, idle, Version, write } from './online'

/** Something that nobody could go on with isn't worth a question. */
const playable = (text: string) => {
  try {
    return begun(revive(text))
  } catch {
    return false
  }
}

/** Before the game reads its save: what came from the old address is the game, if there is none here. */
export function moveIn() {
  try {
    if (waiting(localStorage) !== undefined && kept() === null) settle(localStorage, { all: true })
  } catch { /* No room. It waits for the next time. */ }
}

/** When something came from the old address although there is a game here, ask which one to play. Call every few seconds. */
export async function watchOlder() {
  try {
    const old = waiting(localStorage)
    if (old === undefined || !idle()) return
    const own = () => JSON.stringify(app.game.own)
    if (old === null || !playable(old)) return settle(localStorage)
    if (deeds(old) === deeds(own())) return settle(localStorage, { here: true })
    if (!begun(app.game.own)) {
      if (swap(old)) settle(localStorage, { here: true })
      return
    }
    const pick = await ask<'here' | 'old'>(({ answer }) => (
      <Modal title="Which game do you want to play?" close={() => answer()}>
        <p class="note">You also have a game from parallax.stayputgames.com, where Parallax Ascension used to be. The one you don’t pick is kept in Settings.</p>
        <Version title="The one you’re playing" text={own()} pick={() => answer('here')} />
        <Version title="From the old address" text={old} when={revive(old).last} pick={() => answer('old')} />
      </Modal>
    ))
    app.held = 0
    // Kept first, so that neither is lost if this goes wrong.
    settle(localStorage)
    if (pick === 'old') swap(old)
  } catch (e) {
    console.warn('The game from the old address has to wait:', e)
  }
}

/** Go on with another game from this browser. The present one is kept in its place. */
function swap(text: string): boolean {
  if (begun(app.game.own)) keep(localStorage, JSON.stringify(app.game.own))
  // The account holds the present one, so it has to ask before it takes the other.
  apart(localStorage)
  if (!write('1', text)) return false
  drop(localStorage, text)
  return true
}

/** The games in this browser that another one took the place of. */
export function Others() {
  const all = others(localStorage).filter(playable)
  if (!all.length) return null
  const use = (text: string) => {
    try {
      swap(text)
    } catch {
      app.warn = 'There’s no room here for both games.'
      redraw()
    }
  }
  return (
    <>
      <p class="note">You have another game in this browser. If you play it, this one is kept here in its place.</p>
      {all.map((text) => <Button key={text} onClick={() => use(text)}>Play {describe(text)}</Button>)}
    </>
  )
}
