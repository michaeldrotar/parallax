import { useMemo, useState } from 'preact/hooks'
import { ASIDES, STORY } from '../data/story'
import { num, time } from '../core/format'
import { Game } from '../core/game'
import { PHASES } from '../scenes/scene'
import { Achievements } from './achievements'
import { app } from './app'
import { Dialog, Stat, Tabs } from './kit'
import { Places } from './places'

/** There is somewhere to play freely, and the player has not seen where. */
export const newPlaces = () => !app.game.own.count.free && app.game.places().length > 0

export function Journal() {
  const playing = app.game
  const places = playing.places()
  const [tab, setTab] = useState<'story' | 'wins' | 'numbers' | 'free'>(newPlaces() || playing.free ? 'free' : 'story')
  // The journal is the player's own, whatever is being played.
  const g = useMemo(() => (playing.home ? new Game(playing.home) : playing), [playing.home])
  const s = g.s
  if (tab === 'free') s.count.free = 1
  const told = s.log.map((id) => ({ id, life: +(id.split('@')[1] ?? 0), line: STORY.find((l) => l.id === id.split('@')[0]) ?? ASIDES.find((l) => l.id === id) })).filter((x) => x.line)
  const groups: { title: string; lines: string[] }[] = []
  for (const t of told) {
    const l = t.line as (typeof STORY)[number]
    const life = t.life || l.from || 0
    const title = l.phase ? `${PHASES[l.phase as 1].name}${life > 1 ? `, ${ordinal(life)} life` : ''}` : 'In passing'
    const last = groups.find((x) => x.title === title)
    if (last) last.lines.push(l.text)
    else groups.push({ title, lines: [l.text] })
  }
  const tabs = [
    { id: 'story' as const, name: 'Story' },
    { id: 'wins' as const, name: 'Achievements' },
    { id: 'numbers' as const, name: 'Numbers' },
    ...(places.length ? [{ id: 'free' as const, name: 'Free play' }] : []),
  ]
  return (
    <Dialog wide tabs={<Tabs label="Journal" tabs={tabs} at={tab} go={setTab} />}>
      {tab === 'story' && (groups.length ? [...groups].reverse().map((x) => (
        <section class="chapter"><h3>{x.title}</h3>{x.lines.map((t) => <p class="story">{t}</p>)}</section>
      )) : <p class="note">The first page is still blank.</p>)}
      {tab === 'wins' && <Achievements g={g} />}
      {tab === 'free' && <Places />}
      {tab === 'numbers' && (
        <div class="sec">
          <Stat label="Energy across all lives" value={num(s.allTime, s.settings.sci)} />
          <Stat label="Since you first woke" value={time((g.now() - s.created) / 1000)} />
          <Stat label="Lives" value={s.cycle} />
          <Stat label="Flow of time" value={`×${g.pace().toFixed(2)}`} />
          <Stat label="Stars lit" value={g.starCount} />
          <Stat label="Constellations finished" value={g.finished.length} />
          <Stat label="Longest rally" value={s.tally.bestRally ?? 0} />
          {Object.values(PHASES).filter((p) => (s.mastery[p.id] ?? 0) > 0 && p.id > 3).map((p) => <Stat label={`Mastery: ${p.name}`} value={g.mastery(p.id)} hint="Grows as you earn rewards by playing this phase" />)}
        </div>
      )}
    </Dialog>
  )
}
const ordinal = (n: number) => ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'][n] ?? `${n}th`
