import { CONSTELLATIONS } from '../data/constellations'
import { parse } from './effects'
import { Game } from './game'
import { live, span } from './jump'
import { fresh, type Save } from './save'
import type { PhaseId } from './types'

/** A phase with every star it can have, for free play. Which powers are chosen comes from the player's own life. */
export function everything(phase: PhaseId, own: Save, now = Date.now()): Save {
  const s = fresh(now)
  s.phase = phase
  s.count = { hits: 10, [`guide${phase}`]: 1 }
  s.mastery = { [phase]: Math.max(own.mastery[phase] ?? 0, 60000) }
  for (let p = 1; p < phase; p++) s.stars[`gate.${p}`] = 1
  for (const c of CONSTELLATIONS) if (!c.dream && (c.phase <= phase || c.id === 'Lyr')) c.fx.forEach((f, i) => (s.stars[`${c.id}.${i}`] = parse(f).ranks))
  const g = new Game(s)
  if (g.auto) live(g, span(phase))
  Object.assign(s.choice, own.choice)
  // It opens as the phase does.
  s.phaseTau = 0
  return s
}
