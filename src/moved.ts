import { apart } from './core/apart'

/**
 * Browsers keep saves per address, so when the game moves, the old address sends them along
 * in the link, and the new one puts them in place before the game reads them. The game has
 * been at michaeldrotar.com/parallax, then at parallax.stayputgames.com. Links go one address
 * at a time, because the older an address is, the older the save it still holds.
 */
export interface Move {
  from: string
  /** What a browser keeps once it has taken the saves from there. */
  done: string
  /** Asked when the browser hides where a link came from, because anybody could write one. */
  trust: string
  /** Asked when there are other saves here. */
  replace: string
}
/** Handled at parallax.stayputgames.com, by `leave.ts`. */
export const FIRST: Move = {
  from: 'https://www.michaeldrotar.com',
  done: 'parallax.moved',
  trust: 'Bring your Parallax save here from michaeldrotar.com?',
  replace: 'You have one Parallax save from michaeldrotar.com and another from parallax.stayputgames.com. Replace the one from parallax.stayputgames.com with the one from michaeldrotar.com?',
}
/** Handled at parallaxascension.stayputgames.com, by `arrive.ts`, and by `older.tsx` once the game runs. */
export const SECOND = {
  from: 'https://parallax.stayputgames.com',
  done: 'parallax.renamed',
  trust: 'Bring your Parallax save here from parallax.stayputgames.com?',
}
/** Where the game is now. */
export const HERE = 'https://parallaxascension.stayputgames.com'

const HEAD = '#moved='
const SAVE = 'parallax.save'
const FREE = `${SAVE}.free`
/** Games that another one took the place of. The player can go back to them in Settings. */
const OTHERS = `${SAVE}.others`
/** What has come from the old address, until the game puts it in place. */
const CAME = 'parallax.came'
/** The old address has said what it has. */
const TOLD = 'parallax.told'
/** Some people once turned off being counted. That goes with them, whichever save they keep. */
const UNCOUNTED = 'uncounted'
/** Everything but previews, which window is playing, and what has been taken from where. */
const goes = (key: string) => key === UNCOUNTED || (/^parallax\b/.test(key) && !/\.(window|moved|renamed|came|told)$|^parallax\.save\.dev\b/.test(key))

/** The end of a link that takes along what is kept here. `hash` is what the link ended with already. */
export function pack(box: Storage, hash = ''): string {
  const keys = Array.from({ length: box.length }, (_, i) => box.key(i)!).filter(goes)
  if (!keys.length) return hash
  const bytes = new TextEncoder().encode(JSON.stringify(Object.fromEntries(keys.map((k) => [k, box.getItem(k)]))))
  return HEAD + btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')) + hash
}

function unpack(text: string): Record<string, string> | null {
  try {
    const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
    const all = Object.entries(JSON.parse(new TextDecoder().decode(bytes)))
    return Object.fromEntries(all.filter((e): e is [string, string] => goes(e[0]) && typeof e[1] === 'string'))
  } catch {
    return null
  }
}

/** What a link brings, if it can be trusted, and what it ended with before that was added. */
function open({ from, done, trust }: Omit<Move, 'replace'>, hash: string, referrer: string, box: Storage, ask: (question: string) => boolean): { text?: string; rest: string } {
  if (!hash.startsWith(HEAD)) return { rest: hash }
  const [text, ...more] = hash.slice(HEAD.length).split('#')
  // A second lot of saves is somebody's trick to have them sent on from here.
  const rest = more.length && !`#${more[0]}`.startsWith(HEAD) ? `#${more.join('#')}` : ''
  return box.getItem(done) || !(referrer ? referrer.startsWith(`${from}/`) : ask(trust)) ? { rest } : { text, rest }
}

/** Put what the older address sent in place at the one in between, once. Returns the rest of the link. */
export function take(move: Move, hash: string, referrer: string, box: Storage, ask: (question: string) => boolean): string {
  const { text, rest } = open(move, hash, referrer, box, ask)
  const all = text && unpack(text)
  if (!all) return rest
  const { [UNCOUNTED]: uncounted, ...saves } = all
  if (uncounted !== undefined) box.setItem(UNCOUNTED, uncounted)
  const taken = Object.entries(saves).some(([k, v]) => ![null, v].includes(box.getItem(k)))
  if (!taken || ask(move.replace)) place(saves, box)
  else if (saves[SAVE]) keep(box, saves[SAVE])
  box.setItem(move.done, '1')
  return rest
}

/** Put saves in place of whatever is here, which is kept. */
function place({ [OTHERS]: more, ...saves }: Record<string, string>, box: Storage) {
  const old = box.getItem(SAVE)
  if (saves[SAVE] && old && old !== saves[SAVE]) keep(box, old)
  for (const text of list(more)) keep(box, text)
  for (const [k, v] of Object.entries(saves)) box.setItem(k, v)
  // Free play belongs to the save beside it.
  if (saves[SAVE] && !saves[FREE]) box.removeItem(FREE)
  if (saves[SAVE]) apart(box)
}

const list = (json: string | null | undefined): string[] => {
  try {
    const all = JSON.parse(json!)
    return Array.isArray(all) ? all.filter((text) => typeof text === 'string') : []
  } catch {
    return []
  }
}
export const others = (box: Storage) => list(box.getItem(OTHERS))
/** Throws if there is no room, so that nothing takes the place of a game that could not be kept. */
export function keep(box: Storage, text: string) {
  const all = others(box)
  if (!all.includes(text)) box.setItem(OTHERS, JSON.stringify([...all, text]))
}
export const drop = (box: Storage, text: string) => box.setItem(OTHERS, JSON.stringify(others(box).filter((other) => other !== text)))

// ── At the new address ─────────────────────────────────────────────────────
// Any page can be told what the old address has. Only the window that plays may put it in place.

/** Whether the old address has yet to say what it has. */
export const wanted = (box: Storage) => [TOLD, CAME, SECOND.done].every((k) => box.getItem(k) === null)

/** Remember what the old address has. `packed`: what `pack` made of it there. */
export function hear(packed: string, box: Storage) {
  if (packed.startsWith(HEAD)) put(packed.slice(HEAD.length), box)
  box.setItem(TOLD, '1')
}
function put(text: string, box: Storage) {
  const all = unpack(text)
  if (!all) return
  // At once, because counting starts with the page.
  if (all[UNCOUNTED] !== undefined) box.setItem(UNCOUNTED, all[UNCOUNTED])
  box.setItem(CAME, text)
}
/** The same for a link from there. Returns the rest of the link. */
export function receive(hash: string, referrer: string, box: Storage, ask: (question: string) => boolean): string {
  const { text, rest } = open(SECOND, hash, referrer, box, ask)
  if (text) put(text, box)
  return rest
}

/** The save that waits to be put in place: null if something came without one, undefined if nothing did. */
export function waiting(box: Storage): string | null | undefined {
  const text = box.getItem(CAME)
  return text === null ? undefined : (unpack(text)?.[SAVE] ?? null)
}
/** Done with what came. `all`: put everything in place. Otherwise its save is kept with the other games, unless it is `here` now. */
export function settle(box: Storage, { all = false, here = false } = {}) {
  const came = unpack(box.getItem(CAME) ?? '') ?? {}
  if (all) place(came, box)
  else for (const text of [...list(came[OTHERS]), ...(came[SAVE] && !here ? [came[SAVE]] : [])]) keep(box, text)
  box.setItem(SECOND.done, '1')
  box.removeItem(CAME)
}
