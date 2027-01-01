import type { ComponentType } from 'preact'
import { useEffect, useLayoutEffect, useReducer, useRef } from 'preact/hooks'
import { loud } from '../audio/mute'
import { num } from '../core/format'
import type { Game } from '../core/game'
import type { Host } from '../scenes/host'
import type { Sound } from '../audio/sound'
import type { Away } from '../core/game'
import type { PhaseId } from '../core/types'
import { seen } from './counts'

export type View = null | 'panel' | 'journal' | 'settings' | 'dream' | 'guide'

/** Everything the interface shares. Mutate, then call `redraw()`. */
export const app = {
  game: null as unknown as Game,
  host: null as unknown as Host,
  sound: null as unknown as Sound,
  view: null as View,
  sky: false,
  /** Story line being shown. */
  line: null as null | { text: string; t: number },
  toast: null as null | { title: string; text: string; t: number },
  away: null as null | Away,
  /** A question about the player's account, over everything else. `later` closes it without an answer. */
  ask: null as null | { view: ComponentType; later: () => void },
  /** Scene on screen; differs from the phase only when revisiting with Déjà vu. */
  place: 1 as PhaseId,
  /** The page of each phase's panel that was open last. */
  pages: {} as Partial<Record<PhaseId, string>>,
  /** What the open page does with keys of its own. */
  pageKeys: null as null | ((e: KeyboardEvent) => boolean),
  dev: false,
  /** A cinematic is running: hide the interface. */
  hush: false,
  /** Until this moment, keep the interface out of the way of a spectacle. */
  quiet: 0,
  /** Why progress is not being saved, for as long as that is so. */
  warn: '',
  /** The player has used a key: show which ones there are, whatever the device. */
  keyed: false,
  /** The name of the controller, while that is what the player uses. */
  pad: null as null | string,
  /** The keyboard for typing with a controller could not be loaded. */
  keyless: false,
  /** The save is being replaced: leave it alone. */
  sealed: false,
  /** Save now, if the game may. */
  save: () => {},
  /** Until this moment, the save stays as it is, because the player's account is being brought in line with it. */
  held: 0,
}

const subs = new Set<() => void>()
export function redraw() {
  for (const f of subs) f()
}
/** The player has changed something in the game: work it out again and show it. */
export function changed() {
  app.game.touch()
  redraw()
}
/** A number, written the way the player likes. */
export const amount = (n: number) => num(n, app.game.s.settings.sci)
/** A handler that does this to the game. */
export const act = (f: () => unknown) => () => {
  f()
  changed()
}
/** Re-render on every change, and `hz` times a second for running numbers. Whatever is inside is drawn with it. */
export function useLive(hz = 5) {
  const [, force] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const f = () => force(0)
    subs.add(f)
    const t = hz ? setInterval(() => document.hidden || f(), 1000 / hz) : 0
    return () => {
      subs.delete(f)
      clearInterval(t)
    }
  }, [hz])
}

/** Keys that a page of the panel answers to itself. Return true for the ones it used. */
export function usePageKeys(f: (e: KeyboardEvent) => boolean) {
  const latest = useRef(f)
  latest.current = f
  // They come and go together with the page.
  useLayoutEffect(() => {
    const keys = (e: KeyboardEvent) => latest.current(e)
    app.pageKeys = keys
    return () => void (app.pageKeys === keys && (app.pageKeys = null))
  }, [])
}

/** Let the settings be heard. */
export function hear() {
  const t = app.game.own.settings
  app.sound.volume(loud(t, 'sound'), loud(t, 'music'))
}

/** Room beside the scene for panels: a desktop window, or a phone on its side. Matches the style sheet. */
export const wide = () => innerWidth >= 900 || (innerWidth > innerHeight && innerHeight <= 500)
/** How much the interface is enlarged on very big screens. */
export const zoom = () => (innerWidth >= 1800 && innerHeight >= 1000 ? 1.25 : 1)

export function toggleSky() {
  // Come back to the build panel, but not to a dialog.
  if (app.view && app.view !== 'panel') {
    app.view = null
    app.sky = true
  } else app.sky = !app.sky
  if (app.sky) seen('star map')
  redraw()
}

export function show(view: View) {
  // From the sky, the build panel comes back even if it was open before.
  app.view = app.view === view && !(app.sky && view === 'panel') ? null : view
  if (app.view === 'panel') app.sky = false
  if (app.view) seen(app.view)
  redraw()
}
