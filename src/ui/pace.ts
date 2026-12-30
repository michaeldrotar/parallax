/** Pictures a second that are enough, unless the player wants every one. */
const MOST = 60
/** Kept apart from the save, because it depends on the screen. */
const KEY = 'parallax.full-rate'

let full = false
try {
  full = localStorage.getItem(KEY) === '1'
} catch { /* Without storage it is off each time. */ }

export const fullRate = () => full
export function setFullRate(on: boolean) {
  full = on
  try {
    if (on) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch { /* It still counts until the page is closed. */ }
}

/**
 * Call `draw` for as many of the screen's own frames as are worth it, evenly
 * spaced. A little more often where the screen's frames do not divide into it.
 */
export function paced(draw: (now: number) => void) {
  let last = -Infinity
  const tick = (now: number) => {
    requestAnimationFrame(tick)
    // Never early on a screen of 120 a second, and never late on one of 60.
    if (!full && now - last < 1000 / MOST - 7) return
    last = now
    draw(now)
  }
  requestAnimationFrame(tick)
}
