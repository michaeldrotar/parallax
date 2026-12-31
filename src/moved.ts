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
/** Handled at parallaxascension.stayputgames.com, by `arrive.ts`. */
export const SECOND: Move = {
  from: 'https://parallax.stayputgames.com',
  done: 'parallax.renamed',
  trust: 'Bring your Parallax save here from parallax.stayputgames.com?',
  replace: 'Parallax is now Parallax Ascension and has moved here from parallax.stayputgames.com. You have a save from there and another one here. Replace the one here with the one from parallax.stayputgames.com?',
}

const HEAD = '#moved='
const SAVE = 'parallax.save'
const FREE = `${SAVE}.free`
const ASKED = 'parallax.asked'
/** Some people once turned off being counted. That goes with them, whichever save they keep. */
const UNCOUNTED = 'uncounted'
/** Everything but previews, which window is playing, and what has been taken from where. */
const goes = (key: string) => key === UNCOUNTED || (/^parallax\b/.test(key) && !/\.(window|moved|renamed|asked)$|^parallax\.save\.dev\b/.test(key))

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

/** Put what a link brought in place, once. Returns what the link ended with before the saves were added. */
export function take({ from, done, trust, replace }: Move, hash: string, referrer: string, box: Storage, ask: (question: string) => boolean): string {
  if (!hash.startsWith(HEAD)) return hash
  const [text, ...more] = hash.slice(HEAD.length).split('#')
  // A second lot of saves is somebody's trick to have them sent on from here.
  const rest = more.length && !`#${more[0]}`.startsWith(HEAD) ? `#${more.join('#')}` : ''
  if (box.getItem(done) || !(referrer ? referrer.startsWith(`${from}/`) : ask(trust))) return rest
  const all = unpack(text)
  if (!all) return rest
  const { [UNCOUNTED]: uncounted, ...saves } = all
  if (uncounted !== undefined) box.setItem(UNCOUNTED, uncounted)
  const entries = Object.entries(saves)
  const taken = entries.some(([k, v]) => ![null, v].includes(box.getItem(k)))
  if (!taken || ask(replace)) {
    for (const [k, v] of entries) box.setItem(k, v)
    // Free play belongs to the save beside it.
    if (saves[SAVE] && !saves[FREE]) box.removeItem(FREE)
    if (saves[SAVE]) apart(box)
  }
  box.setItem(done, '1')
  return rest
}

/**
 * Whether to fetch the saves from the old address before the first game here, for a player who
 * didn't come by an old link. Says yes once, and never if it can't remember that it has.
 */
export function detour(hash: string, referrer: string, box: Storage): boolean {
  const back = referrer ? referrer.startsWith(`${SECOND.from}/`) : hash.startsWith(HEAD)
  if (back || [ASKED, SECOND.done, SAVE].some((k) => box.getItem(k) !== null)) return false
  box.setItem(ASKED, '1')
  return box.getItem(ASKED) === '1'
}
