import { openLoop } from 'stubworks/loop'
import { BUTTON, buttonsOf, openPads, type Pad } from 'stubworks/pad'

/**
 * A controller on a page with a single thing to do, which is what the button that confirms does. So does Start.
 * `seen` hears of each controller that is used. `each` is called while it is there. Returns a way to stop.
 */
export function lone(go: () => void, seen?: (id: string) => void, each?: (pad: Pad) => void) {
  const pads = openPads({ standard: true })
  let on = true
  let id: string | undefined
  const { wake } = openLoop((now) => {
    if (!on) return Infinity
    const pad = pads.read(now)
    if (!pads.connected) return Infinity
    if (!pad || !document.hasFocus()) return
    if (pad.acts && id !== pad.gamepad.id) seen?.((id = pad.gamepad.id))
    // Browsers show a controller at its first press, which may be meant to do no more than that.
    if (!pad.first && (pad.pressed[buttonsOf(pad.gamepad.id).confirm] || pad.pressed[BUTTON.menu])) return go()
    each?.(pad)
  })
  addEventListener('gamepadconnected', wake)
  wake()
  return () => {
    on = false
    removeEventListener('gamepadconnected', wake)
  }
}
