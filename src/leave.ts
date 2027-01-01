/** Sends players on from the game's old address, with their saves. Nothing is deleted here. */
import { FIRST, HERE, pack, take } from './moved'

if (parent !== window) {
  // The game asks from a hidden frame, see `arrive.ts`. Nobody else gets an answer.
  try {
    parent.postMessage(pack(localStorage), HERE)
  } catch { /* A browser that blocks storage has nothing to tell. */ }
} else {
  const { hash, pathname, search } = location
  let end = hash
  try {
    end = pack(localStorage, take(FIRST, hash, document.referrer, localStorage, (q) => confirm(q)))
  } catch { /* A browser that blocks storage has no saves to bring. */ }
  const link = document.querySelector('a')!
  // vercel.json puts /moved before the path.
  link.href = `${HERE}${pathname.replace(/^\/moved\b/, '')}${search}${end}`
  location.replace(link.href)
}
