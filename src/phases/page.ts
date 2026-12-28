import type { ComponentType } from 'preact'
import type { Game } from '../core/game'

/** One tab of a phase's panel. */
export interface Page {
  id: string
  name: string
  view: ComponentType
  /** Whether it is there, if not always. */
  on?: (g: Game) => boolean
  /** Whether something in it can be bought. */
  ready?: (g: Game) => boolean
}
/** Pages with something to earn have no place in free play. */
export const earning = (g: Game) => !g.free
