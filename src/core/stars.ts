import { CONSTELLATIONS, type ConDef } from '../data/constellations'
import sky from '../data/sky.gen.json'
import { parse, type Effect } from './effects'

export interface Point { x: number; y: number }
interface Seen extends Point { mag: number; bv: number; name: string }
export interface Star extends Seen {
  /** Its constellation and its place in it, as in `Lyr.2`. */
  id: string
  con: Con
  i: number
  effects: Effect[]
  /** How often it can be brightened. */
  ranks: number
  /** The stars its lines lead to. */
  near: Star[]
}
interface Drawn extends Point { name: string; r: number; edges: [number, number][] }
export interface Con extends ConDef, Drawn { stars: Star[] }

/** Where everything on the map is: constellations, gates as `gate.N`, and dark stars as `dark.<id>`. */
export const SKY = sky as unknown as Record<string, Point>

export const CONS: Con[] = CONSTELLATIONS.map((def) => {
  const con = { ...def, ...(SKY[def.id] as unknown as Drawn & { stars: Seen[] }) } as Con
  con.stars = con.stars.map((seen, i) => {
    const { options, ranks } = parse(def.fx[i])
    return { ...seen, id: `${def.id}.${i}`, con, i, effects: options[0], ranks, near: [] }
  })
  for (const [a, b] of con.edges) {
    con.stars[a].near.push(con.stars[b])
    con.stars[b].near.push(con.stars[a])
  }
  return con
})
export const CON: Record<string, Con> = Object.fromEntries(CONS.map((c) => [c.id, c]))
export const STARS = CONS.flatMap((c) => c.stars)
export const STAR: Record<string, Star> = Object.fromEntries(STARS.map((s) => [s.id, s]))

/** How far apart two constellations are on the map. */
export const between = (a: string, b: string) => Math.hypot(SKY[a].x - SKY[b].x, SKY[a].y - SKY[b].y)

/** Whether a line from `a` to `b` crosses one from `c` to `d`. */
export function crosses(a: string, b: string, c: string, d: string) {
  const turn = (p: Point, q: Point, r: Point) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x))
  const [p, q, r, s] = [a, b, c, d].map((id) => SKY[id])
  return turn(p, q, r) !== turn(p, q, s) && turn(r, s, p) !== turn(r, s, q)
}
