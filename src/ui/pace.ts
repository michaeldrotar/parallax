import { fullRate, limitBehind } from '../core/device'

/** Pictures a second that are enough, unless the player wants every one. */
const MOST = 60
/** The same while another window has the focus, for whoever wants to save battery. */
const BEHIND = 30

/**
 * Call `draw` for as many of the screen's own frames as are worth it, evenly
 * spaced. A little more often where the screen's frames do not divide into it.
 */
export function paced(draw: (now: number) => void) {
  let last = -Infinity
  const tick = (now: number) => {
    requestAnimationFrame(tick)
    const most = limitBehind() && !document.hasFocus() ? BEHIND : fullRate() ? Infinity : MOST
    // Never early on a screen of 120 a second, and never late on one of 60.
    if (now - last < 1000 / most - 7) return
    last = now
    draw(now)
  }
  requestAnimationFrame(tick)
}
