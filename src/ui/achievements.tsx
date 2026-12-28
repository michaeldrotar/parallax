import { FIRST, FIRSTS, type First } from '../data/firsts'
import { num } from '../core/format'
import type { Game } from '../core/game'
import type { PhaseId } from '../core/types'
import { rgbCss } from '../gfx/gfx'
import { PHASES } from '../scenes/scene'
import { playFree } from './director'
import * as I from './icons'
import { Bar, Button } from './kit'

/** What can still be earned in a phase by playing it, here or in free play. */
export const missing = (g: Game, p: PhaseId) => FIRSTS.filter((f) => f.group === p && f.key && !g.own.firsts.includes(f.id))

/** Every achievement by where it is earned: the present phase first, then those behind it. */
export function Achievements({ g }: { g: Game }) {
  const { firsts, phase, cycle } = g.s
  const places = g.places()
  const seen = Array.from({ length: cycle > 1 ? 10 : phase }, (_, i) => (i + 1) as PhaseId).filter((p) => p !== phase).reverse()
  const left = places.filter((p) => p !== phase).reduce((n, p) => n + missing(g, p).length, 0)
  const groups: { title: string; group: First['group'] }[] = [
    ...[phase, ...seen].map((p) => ({ title: PHASES[p].name, group: p })),
    { title: 'The sky', group: 'sky' },
    { title: 'Along the way', group: 'time' },
    ...(cycle > 1 ? [{ title: 'Later lives', group: 'lives' } as const] : []),
  ]
  const shown = FIRSTS.filter((f) => groups.some((x) => x.group === f.group))
  const ahead = FIRSTS.length - shown.length
  return (
    <>
      <div class="won">
        <div><b>{firsts.length}</b> of {FIRSTS.length}<span>+{Math.round(firsts.length * FIRST * 100)}% energy</span></div>
        <Bar value={firsts.length / FIRSTS.length} label="Achievements earned" />
        <p class="note">Each one adds {FIRST * 100}% to all energy, in every life. {left > 0 ? <><b class="price">{left} left behind in earlier phases.</b> You can still earn {left === 1 ? 'it' : 'them'} in free play.</> : places.length ? 'Nothing is left behind in earlier phases.' : 'None can be missed for good.'}</p>
      </div>
      {groups.map(({ title, group }) => {
        const all = shown.filter((f) => f.group === group)
        const got = all.filter((f) => firsts.includes(f.id)).length
        const p = typeof group === 'number' ? group : null
        const back = p && p !== phase && places.includes(p) && missing(g, p).length > 0
        return (
          <section class="sec wins" key={title}>
            <header>
              <h3>{p && <i style={{ background: rgbCss(PHASES[p].tint) }} />}{title}</h3>
              <span class={`aside ${got === all.length ? 'price' : ''}`}>{got === all.length ? <><I.Star /> All earned</> : `${got} of ${all.length}`}</span>
              {back && <Button label={`Play ${title} freely`} onClick={() => playFree(p)}>Play</Button>}
            </header>
            <ul>
              {all.map((f) => {
                const on = firsts.includes(f.id)
                const have = Math.min(f.have(g), f.goal)
                return (
                  <li key={f.id} class={on ? 'on' : ''}>
                    <I.Star />
                    <span><b>{f.name}</b>{f.text}{!on && f.goal > 1 && <Bar value={have / f.goal} label={f.text} />}</span>
                    {!on && f.goal > 1 && <em>{num(Math.floor(have))}</em>}
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      {ahead > 0 && <p class="note">{ahead} more wait further on.</p>}
    </>
  )
}
