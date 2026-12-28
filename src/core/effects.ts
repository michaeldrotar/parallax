import { SHIFTS, type ShiftName } from '../data/constellations'
import { DRIVERS, FLAGS, STATS, type DriverName, type FlagName, type StatName } from '../data/stats'
import { pct } from './format'

export type Effect =
  | { flag: FlagName }
  | { stat: StatName; op: '*' | '+'; v: number; per?: DriverName }
  /** Something else in each phase. `resolve` says what. */
  | { shift: ShiftName }

export interface StarFx {
  ranks: number
  /** One entry for a star, several for a power that offers a choice. */
  options: Effect[][]
}

function one(src: string): Effect {
  const s = src.trim()
  if (s[0] === '!') {
    const flag = s.slice(1) as FlagName
    if (!(flag in FLAGS)) throw new Error(`Unknown flag ${s}`)
    return { flag }
  }
  if (s[0] === '~') {
    const shift = s.slice(1) as ShiftName
    if (!(shift in SHIFTS)) throw new Error(`Unknown shift ${s}`)
    return { shift }
  }
  const m = s.match(/^([\w.]+)([*+])([\d.]+)(?:@(\w+))?$/)
  if (!m || !(m[1] in STATS) || (m[4] && !(m[4] in DRIVERS))) throw new Error(`Bad effect "${s}"`)
  return { stat: m[1] as StatName, op: m[2] as '*' | '+', v: +m[3], per: m[4] as DriverName | undefined }
}

const cache = new Map<string, StarFx>()
export function parse(src: string): StarFx {
  let r = cache.get(src)
  if (!r) {
    const m = src.match(/^(.*?)(?: x(\d))?$/)!
    r = { ranks: +(m[2] ?? 1), options: m[1].split('|').map((o) => o.split(';').map(one)) }
    cache.set(src, r)
  }
  return r
}

/** What a list of effects comes to in a phase. */
export function resolve(list: Effect[], phase: number): Effect[] {
  return list.flatMap((e) => {
    if (!('shift' in e)) return [e]
    const by = SHIFTS[e.shift] as Record<string, string>
    return parse(by[phase] ?? by.all ?? Object.values(by)[0]).options[0]
  })
}

/** Whole things, such as one more slot, cannot be a little stronger. */
export const whole = (e: { op: '*' | '+'; v: number }) => e.op === '+' && e.v >= 1

export function describe(e: Effect, rank = 1, power = 1): string {
  if ('flag' in e) return FLAGS[e.flag]
  if ('shift' in e) return describe(resolve([e], 0)[0], rank, power)
  const d = STATS[e.stat] as { label: string; u?: string; less?: boolean }
  const n = rank * (whole(e) ? 1 : power)
  if (e.per === 'fresh' || e.per === 'grown') return `${d.label} up to +${Math.round((e.v - 1) * 100 * n)}%, ${DRIVERS[e.per]}`
  if (e.op === '+') return `${d.label} +${d.u === '%' ? pct(e.v * n) : trimmed(e.v * n)}${e.per ? ' ' + DRIVERS[e.per] : ''}`
  if (e.per) return `${d.label} +${percent((e.v - 1) * 100 * n)}% ${DRIVERS[e.per]}`
  const m = e.v ** n
  return m < 1 ? `${d.label} −${Math.round((1 - m) * 100)}%` : m < 2 ? `${d.label} +${Math.round((m - 1) * 100)}%` : `${d.label} ×${trimmed(m)}`
}

const percent = (n: number) => (n < 10 ? trimmed(n) : String(Math.round(n)))
const trimmed = (n: number) => String(Math.round(n * 100) / 100)
