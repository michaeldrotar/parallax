/**
 * Takes in the saves that a link from the game's old address brings. Every page loads it first.
 * The first time a browser opens the game itself, it goes to the old address and straight back.
 */
import { detour, SECOND, take } from './moved'

const { hash, hostname, pathname, search } = location
const { referrer } = document
const FROM = 'parallax.from'
let rest = hash
let leaving = false
try {
  rest = take(SECOND, hash, referrer, localStorage, (q) => confirm(q))
  // Search engines have no saves, and would only see a page that sends them away.
  if (hostname === 'parallaxascension.stayputgames.com' && /^\/play\b/.test(pathname) && !/bot|crawl|spider/i.test(navigator.userAgent)) {
    leaving = detour(hash, referrer, localStorage)
    // Visits are counted by where they came from, which isn't the old address.
    const from = sessionStorage.getItem(FROM)
    if (leaving) sessionStorage.setItem(FROM, referrer)
    else if (from !== null) {
      sessionStorage.removeItem(FROM)
      Object.defineProperty(document, 'referrer', { value: from })
    }
  }
} catch { /* Without storage there is nothing to keep. */ }

if (leaving) {
  location.replace(`${SECOND.from}/moved${pathname}${search}${rest}`)
  // Nothing after this may start.
  await new Promise(() => {})
}
if (rest !== hash) {
  history.replaceState(null, '', pathname + search)
  if (rest) location.replace(rest)
}
