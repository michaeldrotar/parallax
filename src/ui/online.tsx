import type { ComponentType } from 'preact'
import { useState } from 'preact/hooks'
import { time } from '../core/format'
import { begun, clear, deeds, fresh, kept, reach, revive, store, VERSION, type Save } from '../core/save'
import { PHASES } from '../scenes/scene'
import { amount, app, redraw } from './app'
import { carryOn, toast } from './director'
import { Button, Modal } from './kit'
import { fromStudio, out, reached } from './out'
import { mine } from './seat'

/**
 * Keeps the game in the player's Stay Put Games account. The game saves in the browser as always, and the
 * studio's shared script does the rest: https://github.com/michaeldrotar/stay-put-games#keep-saves-in-an-account
 */
const SCRIPT = import.meta.env.VITE_ACCOUNT ?? 'https://www.stayputgames.com/account/account.js'

type Status = 'saving' | 'saved' | 'offline' | 'waiting' | 'outdated' | 'unreadable' | 'large' | null
type State = { signedIn: boolean; status: Status }
/** `left`: why nobody is signed in. 'out' hid the game of whoever was, and 'ended' left it here. */
type Account = { usedBefore(): boolean; left?(): 'out' | 'ended' | null; signIn(): Promise<void>; check(): Promise<void> }
type Clash = { here: string; online: string; savedAt: number; /** The one here was played while signed out, and the other one is on screen. */ guest?: boolean }
export type Shared = { available: boolean; ACCOUNT_PAGE: string; openAccount(game: object, onChange: (s: State) => void): Account }

let account: Account | null = null
let page = ''
/** The player would rather not choose between two versions now. */
let later = false
let checked = 0
/** How often in a row the account, or the script before it, could not be reached. */
let missed = 0
/** The script could not be loaded so far. */
let cut = false
let trying = false
/** Why progress isn't in the account, until it is. Trying again doesn't change that. */
let trouble: Status = null
/** Since when an answer is due, from the account or from the player, or 0. */
let due = 0
export const online: State = { signedIn: false, status: null }

/** The player's own game is on screen, and nothing is in the way of another one taking its place. */
export const idle = () => !app.game.free && !app.hush && !app.ask && !app.sealed && app.game.playRate < 1 && mine()

/** The same for the account's script, which then reads what the browser has. So that is made up to date first. */
const ready = () => {
  if (!idle()) return false
  app.save()
  return true
}

/** Seconds without a touch after which this window follows what the player does on another device. */
const LEFT = 60
const EVERY = 5 * 60_000
/** An answer that takes this long may never come. */
const SLOW = 15_000
/** How long to wait before trying again what has failed that many times in a row. */
const waitAfter = (failed: number) => Math.min(EVERY, 5000 * 2 ** failed)

function check() {
  checked = Date.now()
  void account?.check()
}
/** Call every few seconds. */
function watchOnline() {
  if (document.hidden || !(online.signedIn || online.status === 'waiting')) return
  const since = Date.now() - checked
  if (online.status === 'waiting' ? !later && idle() : online.status === 'offline' ? since > waitAfter(missed) : app.host.idle > LEFT && since > EVERY) check()
}

/** Connect to the account. A game that starts without a connection goes on trying, and does so at once when it's back. */
export async function startOnline(load: () => Promise<Shared> = () => fromStudio(SCRIPT)) {
  let timer: ReturnType<typeof setTimeout>
  const back = () => void (document.hidden || connect())
  const connect = async () => {
    if (trying) return
    trying = true
    clearTimeout(timer)
    due = Date.now()
    const shared = await load().catch(() => null)
    trying = false
    due = 0
    cut = !shared
    if (cut) trouble = 'offline'
    if (shared) {
      removeEventListener('online', back)
      document.removeEventListener('visibilitychange', back)
      missed = 0
      open(shared)
    } else timer = setTimeout(connect, waitAfter(missed++))
    redraw()
  }
  addEventListener('online', back)
  document.addEventListener('visibilitychange', back)
  await connect()
}

function open(shared: Shared) {
  try {
    if (!shared.available) return
    page = shared.ACCOUNT_PAGE
    account = shared.openAccount({ id: 'parallax-ascension', version: VERSION, read: kept, write, idle: ready, describe, progress: deeds, score: reach, started: (text: string) => revive(text).created, choose, adopt: async () => false /* Only an older copy of the script asks this. */ }, (now) => {
      Object.assign(online, now)
      if (now.status !== 'saving') app.held = 0
      if (now.status !== 'saving' && now.status !== 'waiting') due = 0
      else due ||= Date.now()
      if (!now.signedIn || now.status === 'saved') trouble = null
      else if (now.status && now.status !== 'saving') trouble = now.status
      if (now.status === 'offline') missed++
      if (now.status === 'saved') {
        missed = 0
        later = false
        thank()
      }
      redraw()
    })
    checked = Date.now()
    setInterval(watchOnline, 3000)
    // To find out whether that is so, and say it.
    addEventListener('offline', () => void (online.signedIn && check()))
    // Big moments are worth more than waiting for the next time it saves.
    app.game.on((e) => {
      if (!online.signedIn || !['constellation', 'phase', 'reborn'].includes(e.type)) return
      app.save()
      check()
    })
  } catch (e) {
    console.warn('Online saves are off:', e)
  }
}

/** Put a save from the account in place of the one here, and go on with it. */
export function write(_: string, text: string | null): boolean {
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
  if (text === null && !online.signedIn) toast('You’re signed out', 'Your game is safe here. Sign in to carry on.')
  else if (text === null) toast('A new game', 'There is none in your account yet.')
  else toast('Your game is here', describe(text))
  return true
}

const life = (s: Save) => `${s.cycle > 1 ? `Life ${s.cycle}, ` : ''}${PHASES[s.phase].name}`
const stars = (s: Save) => {
  const n = Object.keys(s.stars).filter((id) => !id.startsWith('gate.')).length
  return `${n} ${n === 1 ? 'star' : 'stars'}`
}
export const describe = (text: string) => {
  const s = revive(text)
  return `${life(s)}, ${stars(s)}`
}

/** Ask over everything else. Closing the question answers with undefined. */
export function ask<T>(View: ComponentType<{ answer: (a?: T) => void }>): Promise<T | undefined> {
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

async function choose({ here, online, savedAt, guest }: Clash) {
  if (later) return
  const pick = await ask<'here' | 'online'>(({ answer }) => (
    <Modal title="Which game do you want to use?" close={() => answer()}>
      <p class="note">You have one here and another in your account. The one you don’t pick is kept on your account page, where you can restore it.</p>
      <Version title="On this device" text={here} guest={guest} pick={() => answer('here')} />
      <Version title="In your account" text={online} when={savedAt} pick={() => answer('online')} />
      <Button kind="quiet" onClick={() => answer()}>Decide later</Button>
    </Modal>
  ))
  if (!pick) later = true
  return pick
}

export function Version({ title, text, when, guest, pick }: { title: string; text: string; when?: number; guest?: boolean; pick: () => void }) {
  const s = revive(text)
  return (
    <button type="button" class="btn version" onClick={pick}>
      <b>{title}</b>
      <span>{life(s)}</span>
      <small>{stars(s)}, {s.firsts.length} achievements, {amount(s.energy)} energy{s.saved >= 60 && `, ${time(s.saved)} of saved time`}</small>
      <small>{when ? `Saved ${new Date(when).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : guest ? 'Played while signed out' : 'Playing now'}</small>
    </button>
  )
}

const ASKED = 'parallax.signing-in'
/** Someone who has just signed in sees that it worked. */
function thank() {
  try {
    if (!sessionStorage.getItem(ASKED)) return
    sessionStorage.removeItem(ASKED)
    if (!app.toast) toast('You’re signed in', 'Your account keeps your game, so you can play on any device.')
  } catch { /* It says so in Settings too. */ }
}

/** Someone is signed in, whether or not their account can be reached. Without the script, the cookie that it goes by tells. */
export const hasAccount = () => (account ? online.signedIn : /(^|; )__client_uat\w*=[1-9]/.test(document.cookie))

const left = () => (account?.left ? account.left() : account?.usedBefore() ? 'ended' : null)

/** What the player should know of without opening the settings. `calm`: there is nothing for them to do. */
export function notice(): { text: string; calm?: boolean } | null {
  if (!hasAccount()) return left() === 'ended' && begun(app.game.own) && !app.warn && !app.ask ? { text: 'You’re not signed in. Sign in under Settings to save your game online too.', calm: true } : null
  if (trouble === 'outdated') return { text: 'Reload the page to go on saving to your account.' }
  if (trouble === 'waiting' && later) return { text: 'Your account has another game, so this one is only saved on this device. Choose one in Settings.' }
  const slow = due > 0 && Date.now() - due > SLOW
  // The opening stays quiet: nothing in it goes to the account yet. And nothing is safe here while the browser won't save.
  if (!(trouble || slow) || !begun(app.game.own) || app.warn || app.ask) return null
  if (trouble === 'large') return { text: 'Your game is too large for your account. It’s safe on this device.', calm: true }
  if (trouble === 'unreadable') return { text: 'The game in your account can’t be opened. Yours is safe on this device.', calm: true }
  if (trouble === 'waiting') return slow ? { text: `Your account has another version of your game. You can choose ${app.game.free ? 'once you’re back in your game' : 'when you take a break'}. This one is safe on this device.`, calm: true } : null
  return { text: 'Your game isn’t reaching your account. It’s safe on this device and goes there by itself.', calm: true }
}

const WHERE = {
  out: 'You’re signed out. Your game is safe here. Sign in to carry on.',
  ended: 'You’re not signed in, so your game is only being saved in this browser. Sign in to save it online too.',
}
const SAYS: Record<Exclude<Status, null>, () => string> = {
  saving: () => 'Saving to your account…',
  saved: () => (begun(app.game.own) ? 'Your game is saved in your account.' : 'You’re signed in. Your account keeps your game once you leave The Dark.'),
  offline: () => 'Your account can’t be reached. Your game is still saved in this browser, and goes to your account once you’re back online.',
  waiting: () => (app.game.free ? 'Your account has another version of your game. Go back to your game to use it.' : 'Your account has another version of your game.'),
  outdated: () => 'Your account has a game from a newer version of Parallax Ascension. Reload the page.',
  large: () => 'Your game is too large for your account, so it’s only being saved in this browser.',
  unreadable: () => 'The game in your account couldn’t be opened, so it was left as it is.',
}

/** Where the game is kept, and the way to an account. */
export function Online() {
  const [failed, setFailed] = useState(false)
  if (!account) return <p class="note" role="status">{!cut ? 'Your game is saved in this browser.' : hasAccount() ? SAYS.offline() : 'Your game is saved in this browser. You can sign in to an account once you’re back online.'}</p>
  const { signedIn, status } = online
  if (signedIn) {
    return (
      <div class="online">
        <p class="note" role="status">{failed ? 'Your account page can’t be reached. Try again once you’re back online.' : status ? (SAYS[status] ?? SAYS.offline)() : 'You’re signed in.'}</p>
        {status === 'waiting' && !app.game.free ? <Button kind="main" onClick={() => { later = false; check() }}>Choose</Button> : <a class="btn" href={page} onClick={out(() => setFailed(true))}>Account</a>}
      </div>
    )
  }
  const signIn = () => {
    setFailed(false)
    try {
      sessionStorage.setItem(ASKED, '1')
    } catch {}
    app.save()
    // Signing in leaves the game, so it must not start without a connection.
    void reached(page).then((ok) => (ok ? account!.signIn() : Promise.reject())).catch(() => setFailed(true))
  }
  const why = left()
  return (
    <div class="online">
      <p class="note" role="status">{failed ? 'Sign-in can’t be reached. Your game is still saved in this browser. Try again once you’re back online.' : why ? WHERE[why] : 'Your game is saved in this browser. Sign in to keep it in an account and play on any device.'}</p>
      <Button onClick={signIn}>Sign in</Button>
    </div>
  )
}
