import type { Game } from '../core/game'
import { report, reportLeaving } from '../core/report'
import { CON } from '../core/stars'

const opened = new Set<string>()
/** A part of the interface has been opened. */
export const seen = (view: string) => void opened.add(view)

/** Count how far players get and what they choose. */
export function follow(g: Game, returning: boolean) {
  const where = () => ({ phase: g.own.phase, life: g.own.cycle })
  report('game_started', { returning, ...where() })
  g.on((e) => {
    if (e.type === 'phase') {
      const { choice, created } = g.s
      const powers = g.finished.filter((id) => CON[id].phase === e.to - 1 && !CON[id].dream).map((id) => `${CON[id].name} ${(choice[id] ?? 0) + 1}`)
      report('phase_reached', { ...where(), days: Math.floor((g.now() - created) / 864e5), powers })
    }
    if (e.type === 'constellation') report('constellation_finished', { constellation: CON[e.id].name, ...where() })
    if (e.type === 'feat') report('feat_reached', { feat: e.text, ...where() })
    if (e.type === 'reborn') report('life_started', where())
  })
  reportLeaving(() => {
    const views = [...opened]
    opened.clear()
    return { ...where(), progress: Math.round((g.free ? 0 : g.progress()) * 100) / 100, free_play: g.free, opened: views }
  })
}
