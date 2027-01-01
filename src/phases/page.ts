import type { ComponentType } from 'preact'
import type { Game } from '../core/game'

/** What a page is given: the game, and the state of the phase's engine. */
export interface View<L> { g: Game; l: L }
/** One tab of a phase's panel. It is drawn again a few times a second. */
export interface Page<L = any> {
  id: string
  name: string
  view: ComponentType<View<L>>
  /** Whether it is there, if not always. */
  on?: (g: Game) => boolean
  /** Whether something in it can be bought. */
  ready?: (g: Game, l: L) => boolean
}
/** Pages with something to earn have no place in free play. */
export const earning = (g: Game) => !g.free
