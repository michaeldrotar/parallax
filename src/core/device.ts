/** A choice kept on this device and apart from the save. Call it to read it, or with a new value to change it. */
function kept(name: string) {
  const key = `parallax.${name}`
  // Read when it is first asked for, because the game may yet move in from its old address.
  let on: boolean | undefined
  const read = () => {
    try {
      return localStorage.getItem(key) === '1'
    } catch {
      return false // Without storage it is off each time.
    }
  }
  return (to = (on ??= read())) => {
    if (to === (on ??= read())) return on
    on = to
    try {
      if (on) localStorage.setItem(key, '1')
      else localStorage.removeItem(key)
    } catch { /* It still counts until the page is closed. */ }
    return on
  }
}

/** Draw every frame that the screen can show. */
export const fullRate = kept('full-rate')
/** Draw fewer while another window has the focus. */
export const limitBehind = kept('limit-behind')
/** Keep the sound on then. */
export const soundBehind = kept('sound-behind')
