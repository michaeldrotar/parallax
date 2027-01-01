/**
 * Takes in the saves that a link from the game's old address brings. Every page loads it first.
 * The game itself also asks the old address what it has, until that has answered once.
 */
import { hear, receive, SECOND, wanted } from './moved'

/** How long a first game waits for the answer. One that comes later still counts. */
const PATIENCE = 2000

const { hash, hostname, pathname, search } = location
let rest = hash
try {
  rest = receive(hash, document.referrer, localStorage, (q) => confirm(q))
  if (hostname === 'parallaxascension.stayputgames.com' && /^\/play\b/.test(pathname) && navigator.onLine && wanted(localStorage)) {
    const answer = askThere()
    // Whoever has a save here can start with that.
    if (localStorage.getItem('parallax.save') === null) await answer
  }
} catch { /* Without storage there is nothing to keep. */ }

if (rest !== hash) {
  history.replaceState(null, '', pathname + search)
  if (rest) location.replace(rest)
}

/** Ask the old address in a hidden frame. Both are on stayputgames.com, so the browser lets it see its own saves there. */
function askThere(): Promise<void> {
  return new Promise((go) => {
    const frame = Object.assign(document.createElement('iframe'), { src: `${SECOND.from}/moved`, hidden: true })
    addEventListener('message', function told({ origin, source, data }) {
      if (origin !== SECOND.from || source !== frame.contentWindow || typeof data !== 'string') return
      removeEventListener('message', told)
      frame.remove()
      try {
        hear(data, localStorage)
      } catch { /* No room. It is asked again the next time. */ }
      go()
    })
    // The answer comes before this, unless the page there didn't load.
    frame.onload = () => setTimeout(go, 200)
    setTimeout(go, PATIENCE)
    document.body.append(frame)
  })
}
