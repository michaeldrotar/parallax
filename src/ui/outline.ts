import type { IconNode } from 'lucide'

const cache = new WeakMap<IconNode, string>()
/** An icon as a single path, in a box of 24 by 24. */
export function outline(icon: IconNode): string {
  let d = cache.get(icon)
  if (d === undefined) cache.set(icon, (d = icon.map(shape).join('')))
  return d
}

function shape([tag, a]: IconNode[number]): string {
  const n = (k: string) => +(a[k] ?? 0)
  const oval = (x: number, y: number, rx: number, ry: number) => `M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0`
  switch (tag) {
    // From the corner, wherever the shape before it ended.
    case 'path': return `M0 0${a.d}`
    case 'circle': return oval(n('cx'), n('cy'), n('r'), n('r'))
    case 'ellipse': return oval(n('cx'), n('cy'), n('rx'), n('ry'))
    case 'line': return `M${n('x1')} ${n('y1')}L${n('x2')} ${n('y2')}`
    case 'polyline': return `M${a.points}`
    case 'polygon': return `M${a.points}Z`
    case 'rect': {
      const r = n('rx') || n('ry')
      const [w, h] = [n('width') - 2 * r, n('height') - 2 * r]
      const c = (x: number, y: number) => (r ? `a${r} ${r} 0 0 1 ${x * r} ${y * r}` : '')
      return `M${n('x') + r} ${n('y')}h${w}${c(1, 1)}v${h}${c(-1, 1)}h${-w}${c(-1, -1)}v${-h}${c(1, -1)}z`
    }
  }
  throw new Error(`Cannot draw ${tag}`)
}

const drawn = new WeakMap<IconNode, number[][]>()
/** The same icon as straight strokes, [x0, y0, x1, y1] each, in a box from −1 to 1. Needs a browser. */
export function strokes(icon: IconNode): number[][] {
  let out = drawn.get(icon)
  if (out) return out
  drawn.set(icon, (out = []))
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', outline(icon))
  const STEP = 0.25
  const n = Math.ceil(path.getTotalLength() / STEP)
  const at = (i: number) => {
    const p = path.getPointAtLength(Math.min(i * STEP, n * STEP))
    return [p.x / 12 - 1, p.y / 12 - 1]
  }
  let from = at(0)
  let last = from
  for (let i = 1; i <= n; i++) {
    const p = at(i)
    const leap = Math.hypot(p[0] - last[0], p[1] - last[1]) > (STEP / 12) * 1.2
    // One stroke for as long as the line runs straight.
    const [ax, ay, bx, by] = [last[0] - from[0], last[1] - from[1], p[0] - last[0], p[1] - last[1]]
    const bend = Math.abs(ax * by - ay * bx) > 0.12 * Math.hypot(ax, ay) * Math.hypot(bx, by)
    if (leap || bend) {
      if (last !== from) out.push([...from, ...last])
      from = leap ? p : last
    }
    last = p
  }
  if (last !== from) out.push([...from, ...last])
  return out
}
