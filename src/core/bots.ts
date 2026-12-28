import { CONSTELLATIONS } from '../data/constellations'
import { FIRSTS } from '../data/firsts'
import { SKY, type Game } from './game'

/** Earns the achievements for playing the phases behind it, as someone who plays a little would have. */
export function handBot(g: Game) {
  for (const f of FIRSTS) if (f.key && +f.group < g.s.phase) g.s.tally[f.key] = Math.max(g.s.tally[f.key] ?? 0, f.goal)
}

/**
 * Uses what later lives bring. `most` is how much of it the player bothers with:
 * prices assume a little, so that caring about it pays and ignoring it is no disaster.
 */
export function dreamBot(g: Game, most = 0.25) {
  const s = g.s
  if (!s.dark.length) return
  const big = [...g.finished].sort((a, b) => SKY[b].stars.length - SKY[a].stars.length)
  if (s.dark.includes('ascend')) for (const id of big) if (s.ascendant.length < Math.ceil(g.stat('ascend') * most) && !s.ascendant.includes(id)) g.toggleAscendant(id)
  if (s.dark.includes('companion') && !s.companion && s.phase > 5) g.setCompanion(5)
  if (s.dark.includes('filaments') && s.filaments.length < Math.floor(g.stat('filaments') * most)) {
    let best: [string, string] | null = null
    let far = 0
    for (const a of big) for (const b of big) {
      const d = Math.hypot(SKY[a].x - SKY[b].x, SKY[a].y - SKY[b].y)
      if (a < b && d > far && d < 60 && !g.filamentBlock(a, b)) {
        far = d
        best = [a, b]
      }
    }
    if (best) g.tie(...best)
  }
  if (s.dark.includes('far')) {
    // Across for a quarter of the time.
    const over = Math.floor(s.tau / 21600) % 4 === 3
    if (over !== s.crossed) {
      s.crossed = over
      g.touch()
    }
    if (s.shadow >= g.reflectCost() && s.reflected.length < 14 * most) {
      let best = ''
      let top = g.rate()
      for (const c of CONSTELLATIONS)
        if (c.phase === s.phase || c.dream) c.fx.forEach((_, i) => {
          const id = `${c.id}.${i}`
          if (!g.rank(id) || s.reflected.includes(id) || !g.reflectable(id)) return
          // See what it would do, then put it back.
          s.reflected.push(id)
          g.touch()
          if (g.rate() > top) {
            top = g.rate()
            best = id
          }
          s.reflected.pop()
          g.touch()
        })
      if (best) g.reflect(best)
    }
  }
}

/** What a player's time is worth just now, on a log scale: energy, what buys the engine's growth, and playing. */
export function worth(g: Game): number {
  if (!g.auto) return Math.log(g.stat('energy') * g.stat('hit') * g.stat('rallyPow'))
  const { e, l } = g.engine()!
  // Dust says nothing by itself: a collapse takes it all.
  const growth = g.s.phase === 6 ? 0 : 0.25 * Math.log(e.material?.rate(g, l) || 1)
  return Math.log(g.stat('energy') * e.output(g, l) * g.stat('pace') * (1.06 + 0.28 * g.stat('active'))) + growth
}

/** Tries every power in turn and keeps what helps. With `deep`, the engine is tended for a while with each before judging it. */
export function powerBot(g: Game, deep = false) {
  const x = g.auto ? g.engine()! : null
  const judge = () => {
    if (!deep || !x) return worth(g)
    const was = structuredClone(x.l)
    const h = Math.min(21600, Math.max(600, g.s.phaseTau / 30))
    for (let i = 0; i < 8; i++) {
      x.e.bot(g, x.l)
      x.e.tick(g, x.l, h)
    }
    const v = worth(g)
    Object.assign(x.l, was)
    return v
  }
  for (const { id, side, options } of g.powers()) {
    if (options.length < 2) continue
    const v = options.map((_, k) => {
      g.s.choice[id] = k
      g.touch()
      return judge()
    })
    const top = v.indexOf(Math.max(...v))
    g.s.choice[id] = v[top] > v[side] + 0.005 ? top : side
    g.touch()
  }
}
