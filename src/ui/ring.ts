import { useEffect, useRef, useState } from 'preact/hooks'
import { app, usePageKeys } from './app'

/** The place that was open last in each ring. */
const held: Record<string, number> = {}

/**
 * A ring of `n` places and a list of kinds that fit them. One place is always
 * open. By keys, left and right go round the ring, up and down go through the
 * list, and Enter or a number fits a kind. Nothing is ever taken out. `also`
 * comes first, for keys that mean something else here.
 */
export function useRing<K>(name: string, n: number, have: K[], fitted: (i: number) => K, fit: (i: number, k: K) => void, also?: (e: KeyboardEvent, at: number) => boolean) {
  const [at, setAt] = useState(Math.min(held[name] ?? 0, n - 1))
  const [mark, setMark] = useState<{ at: number; k: K } | null>(null)
  const now = fitted(at)
  const marked = mark?.at === at ? mark.k : now
  const open = (i: number) => {
    held[name] = i
    setAt(i)
    setMark(null)
  }
  const put = (k: K) => {
    setMark({ at, k })
    if (k !== now) fit(at, k)
  }
  usePageKeys((e) => {
    if (also?.(e, at)) return true
    const round = { ArrowRight: 1, ArrowLeft: -1 }[e.code]
    const along = { ArrowDown: 1, ArrowUp: -1 }[e.code]
    const kind = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)
    if (round) open((at + round + n) % n)
    else if (along) setMark({ at, k: have[Math.max(0, Math.min(have.length - 1, have.indexOf(marked) + along))] })
    else if (kind) have[+kind[1] - 1] && put(have[+kind[1] - 1])
    else if (e.code === 'Enter') put(marked)
    else return false
    return true
  })
  // Kept in sight for the keys. A finger finds its own way.
  const drawn = useRef(false)
  useEffect(() => {
    if (drawn.current && (app.keyed || app.pad !== null)) document.querySelector('.ring-mark')?.scrollIntoView({ block: 'nearest' })
    drawn.current = true
  }, [marked, at])
  return { at, open, put, marked }
}
