/**
 * Only one window may play. A second one would earn a second time from the same
 * save, or overwrite what the first has done, so it runs nothing at all until
 * it is this window's turn.
 */

const me = `${Date.now()}.${Math.random()}`
let mark = ''

/** This window is still the one that plays, and may save. A window that slept through losing its turn finds out here. */
export function mine(): boolean {
  try {
    return !mark || localStorage.getItem(mark) === me
  } catch {
    return true
  }
}

interface Seat {
  /** This window's turn. The save is read only now. */
  play: () => void
  /** Another window is playing. `take` asks it to stop. */
  wait: (take: () => void) => void
  /** Another window has taken over: save, then start again at the back of the line. */
  leave: () => void
}

/** How long the window that plays has to save and stop, before it is taken to be asleep. */
const PATIENCE = 1500

export function sit(name: string, { play, wait, leave }: Seat) {
  mark = `${name}.window`
  const start = () => {
    try {
      localStorage.setItem(mark, me)
    } catch {}
    play()
  }
  // Brought back by the browser as it was left, long after its turn has passed.
  addEventListener('pageshow', (e) => e.persisted && location.reload())

  const { locks } = navigator
  if (!locks) {
    // An old browser cannot tell whether the other window is still there, so the newest one plays.
    addEventListener('storage', (e) => {
      if (e.key !== mark || mine()) return
      sessionStorage.setItem(mark, 'wait')
      leave()
    })
    if (!sessionStorage.getItem(mark)) return start()
    return wait(() => {
      sessionStorage.removeItem(mark)
      start()
    })
  }

  let playing = false
  const line = new BroadcastChannel(name)
  const queue = new AbortController()
  const hold = () => {
    playing = true
    clearTimeout(slow)
    start()
    return new Promise<never>(() => {})
  }
  line.onmessage = () => playing && leave()
  const slow = setTimeout(() => wait(() => {
    line.postMessage('take')
    setTimeout(() => {
      if (playing) return
      queue.abort()
      locks.request(name, { steal: true }, hold).catch(leave)
    }, PATIENCE)
  }), 250)
  // Without a lock taken from it, this is granted as soon as the other window closes.
  locks.request(name, { signal: queue.signal }, hold).catch(() => playing && !queue.signal.aborted && leave())
}
