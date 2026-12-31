import type { ComponentType } from 'preact'
import { useState } from 'preact/hooks'
import { time } from '../core/format'
import { clear, deeds, fresh, kept, reach, revive, store, VERSION, type Save } from '../core/save'
import { PHASES } from '../scenes/scene'
import { app, redraw } from './app'
import { carryOn, toast } from './director'
import { Button } from './kit'
import { mine } from './seat'

/**
 * Keeps the game in the player's Stay Put Games account. The game saves in the browser as always, and the
 * studio's shared script does the rest: https://github.com/michaeldrotar/stay-put-games#keep-saves-in-an-account
 */
const SCRIPT = import.meta.env.VITE_ACCOUNT ?? 'https://www.stayputgames.com/account/account.js'

type Status = 'saving' | 'saved' | 'offline' | 'waiting' | 'outdated' | 'unreadable' | 'large' | null
type State = { signedIn: boolean; status: Status }
type Account = { usedBefore(): boolean; signIn(): Promise<void>; check(): Promise<void> }
type Clash = { here: string; online: string; savedAt: number }
export type Shared = { available: boolean; ACCOUNT_PAGE: string; openAccount(game: object, onChange: (s: State) => void): Account }

let account: Account | null = null
let page = ''
/** The player would rather not choose between two versions now. */
let later = false
let checked = 0
export const online: State = { signedIn: false, status: null }

/** The player's own game is on screen, and nothing is in the way of another one taking its place. */
const idle = () => !app.game.free && !app.hush && !app.ask && !app.sealed && app.game.playRate < 1 && mine()

/** Seconds without a touch after which this window follows what the player does on another device. */
const LEFT = 60
const EVERY = 5 * 60_000

function check() {
  checked = Date.now()
  void account?.check()
}
/** Call every few seconds. */
export function watchOnline() {
  if (!online.signedIn || document.hidden) return
  if (online.status === 'waiting' ? !later && idle() : app.host.idle > LEFT && Date.now() - checked > EVERY) check()
}

export async function startOnline(load: () => Promise<Shared> = () => import(/* @vite-ignore */ SCRIPT)) {
  try {
    const shared = await load()
    if (!shared.available) return
    page = shared.ACCOUNT_PAGE
    account = shared.openAccount({ id: 'parallax-ascension', version: VERSION, read: kept, write, idle, describe, progress: deeds, score: reach, started: (text: string) => revive(text).created, choose, adopt }, (now) => {
      Object.assign(online, now)
      if (now.status !== 'saving') app.held = 0
      if (now.status === 'saved') {
        later = false
        thank()
      }
      redraw()
    })
    checked = Date.now()
    setInterval(watchOnline, 3000)
    // Big moments are worth more than waiting for the next time it saves.
    app.game.on((e) => {
      if (!online.signedIn || !['constellation', 'phase', 'reborn'].includes(e.type)) return
      ;(app as any).save?.()
      check()
    })
    redraw()
  } catch (e) {
    console.warn('Online saves are off:', e)
  }
}

/** Put a save from the account in place of the one here, and go on with it. */
function write(_: string, text: string | null): boolean {
  if (app.sealed || !mine()) return false
  let next: Save
  try {
    next = text === null ? fresh() : revive(text)
  } catch {
    return false
  }
  // Sound and picture suit the device.
  next.settings = app.game.own.settings
  if (text === null) clear()
  if (!store(next)) return false
  carryOn(next)
  if (text === null) toast('A new game', 'There is none in your account yet.')
  else toast('Your game is here', describe(text))
  return true
}

const life = (s: Save) => `${s.cycle > 1 ? `Life ${s.cycle}, ` : ''}${PHASES[s.phase].name}`
const stars = (s: Save) => {
  const n = Object.keys(s.stars).filter((id) => !id.startsWith('gate.')).length
  return `${n} ${n === 1 ? 'star' : 'stars'}`
}
const describe = (text: string) => {
  const s = revive(text)
  return `${life(s)}, ${stars(s)}`
}

/** Ask over everything else. Closing the question answers with undefined. */
function ask<T>(View: ComponentType<{ answer: (a?: T) => void }>): Promise<T | undefined> {
  return new Promise((done) => {
    const answer = (a?: T) => {
      app.ask = null
      // The account is about to be compared with the save once more.
      app.held = Date.now() + 5000
      redraw()
      done(a)
    }
    app.held = Infinity
    app.ask = { view: () => <View answer={answer} />, later: () => answer() }
    redraw()
  })
}

async function choose({ here, online, savedAt }: Clash) {
  if (later) return
  const pick = await ask<'here' | 'online'>(({ answer }) => (
    <div class="veil" onClick={() => answer()}>
      <div class="modal" role="dialog" aria-label="Which game do you want to use?" onClick={(e) => e.stopPropagation()}>
        <h2>Which game do you want to use?</h2>
        <p class="note">You have one here and another in your account. The one you don’t pick is kept on your account page.</p>
        <Version title="On this device" text={here} pick={() => answer('here')} />
        <Version title="In your account" text={online} when={savedAt} pick={() => answer('online')} />
        <Button kind="quiet" onClick={() => answer()}>Decide later</Button>
      </div>
    </div>
  ))
  if (!pick) later = true
  return pick
}

function Version({ title, text, when, pick }: { title: string; text: string; when?: number; pick: () => void }) {
  const s = revive(text)
  return (
    <button type="button" class="btn version" onClick={pick}>
      <b>{title}</b>
      <span>{life(s)}</span>
      <small>{stars(s)}, {s.firsts.length} achievements{s.saved >= 60 && `, ${time(s.saved)} of saved time`}</small>
      {when && <small>Saved {new Date(when).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</small>}
    </button>
  )
}

const adopt = async (texts: string[]) =>
  !!(await ask<boolean>(({ answer }) => (
    <div class="veil">
      <div class="modal" role="dialog" aria-label="Copy this game to your account?">
        <h2>Copy this game to your account?</h2>
        <p class="note">Someone played it here with another account: {texts.map(describe).join('; ')}. If you leave it, it comes back when they sign in here again.</p>
        <Button onClick={() => answer(false)}>Leave it and start a new game</Button>
        <Button onClick={() => answer(true)}>Copy it</Button>
      </div>
    </div>
  )))

const ASKED = 'parallax.signing-in'
/** Someone who has just signed in sees that it worked. */
function thank() {
  try {
    if (!sessionStorage.getItem(ASKED)) return
    sessionStorage.removeItem(ASKED)
    if (!app.toast) toast('You’re signed in', 'Your account keeps your game, so you can play on any device.')
  } catch { /* It says so in Settings too. */ }
}

/** Trouble that the player should know of without opening the settings. */
export const notice = () =>
  !online.signedIn ? ''
  : online.status === 'outdated' ? 'Reload the page to go on saving to your account.'
  : online.status === 'waiting' && later ? 'Your account has another game. Choose one in Settings.'
  : ''

const started = () => app.game.own.phase > 1 || app.game.own.cycle > 1
const SAYS: Record<Exclude<Status, null>, () => string> = {
  saving: () => 'Saving to your account…',
  saved: () => (started() ? 'Your game is saved in your account.' : 'You’re signed in. Your account keeps your game once you leave The Dark.'),
  offline: () => 'Your account can’t be reached. Your game is still saved in this browser.',
  waiting: () => (app.game.free ? 'Your account has another version of your game. Go back to your game to use it.' : 'Your account has another version of your game.'),
  outdated: () => 'Your account has a game from a newer version of Parallax Ascension. Reload the page.',
  large: () => 'Your game is too large for your account, so it’s only being saved in this browser.',
  unreadable: () => 'The game in your account couldn’t be opened, so it was left as it is.',
}

/** Where the game is kept, and the way to an account. */
export function Online() {
  const [failed, setFailed] = useState(false)
  if (!account) return <p class="note">Your game is saved in this browser.</p>
  const { signedIn, status } = online
  if (signedIn) {
    return (
      <div class="online">
        <p class="note" role="status">{status ? (SAYS[status] ?? SAYS.offline)() : 'You’re signed in.'}</p>
        {status === 'waiting' && !app.game.free ? <Button kind="main" onClick={() => { later = false; check() }}>Choose</Button> : <a class="btn" href={page}>Account</a>}
      </div>
    )
  }
  const signIn = () => {
    setFailed(false)
    try {
      sessionStorage.setItem(ASKED, '1')
    } catch {}
    ;(app as any).save?.()
    account!.signIn().catch(() => setFailed(true))
  }
  return (
    <div class="online">
      <p class="note" role="status">{failed ? 'Sign-in didn’t load. Your game is still saved in this browser.' : account.usedBefore() ? 'You’re signed out, so your game is only being saved in this browser.' : 'Your game is saved in this browser. Sign in to keep it in an account and play on any device.'}</p>
      <Button onClick={signIn}>Sign in</Button>
    </div>
  )
}
