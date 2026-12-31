/** Sends players on from the game's old address, with their saves. Nothing is deleted here. */
import { FIRST, pack, take } from './moved'

const { hash, pathname, search } = location
let end = hash
try {
  end = pack(localStorage, take(FIRST, hash, document.referrer, localStorage, (q) => confirm(q)))
} catch { /* A browser that blocks storage has no saves to bring. */ }
const link = document.querySelector('a')!
// vercel.json puts /moved before the path.
link.href = `https://parallaxascension.stayputgames.com${pathname.replace(/^\/moved\b/, '')}${search}${end}`
location.replace(link.href)
