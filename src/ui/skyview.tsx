import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { CONSTELLATIONS, DARK_STARS } from '../data/constellations'
import { EMBLEMS } from '../data/emblems'
import { TWINS } from '../data/twins'
import { describe, parse, type Effect } from '../core/effects'
import { mult, num, time } from '../core/format'
import { CON, SKY, type Power } from '../core/game'
import type { PhaseId } from '../core/types'
import { rgbCss } from '../gfx/gfx'
import { PHASES } from '../scenes/scene'
import { app, redraw, useLive, wide, zoom } from './app'
import { toast } from './director'
import * as I from './icons'
import { Key } from './key'
import { Button } from './kit'
import { outline } from './outline'
import { SavedTime } from './saved'
import { SkyMap, type Pick } from './sky'

let map: SkyMap | null = null
/** The one sky, so that it remembers where the player was looking. */
export const skyMap = () => (map ??= new SkyMap(app.game))

type Tab = 'stars' | 'powers' | 'sets' | 'archive'
/** From what changes most often to what changes least. */
const TABS: { id: Tab; name: string; icon: () => ComponentChildren }[] = [
  { id: 'stars', name: 'Stars', icon: I.Star },
  { id: 'powers', name: 'Star powers', icon: I.Burst },
  { id: 'sets', name: 'Constellation powers', icon: I.Figure },
  { id: 'archive', name: 'Archive', icon: I.Archive },
]

const ui = {
  tab: 'stars' as Tab,
  /** What was selected last in each. */
  last: {} as Partial<Record<Tab, Pick | null>>,
  /** What was selected on the map stays put when it is bought. The list moves on to the next thing. */
  onMap: false,
  /** The constellation whose stars are listed. */
  open: null as string | null,
  /** A constellation waiting for another to be tied to. */
  tie: null as string | null,
}
/** Another game is being played: nothing selected in the last one counts. */
export function resetSky() {
  Object.assign(ui, { tab: 'stars', last: {}, onMap: false, open: null, tie: null })
  skyMap().reset()
}
let pickedAt = 0

const key = (p: Pick | null) => JSON.stringify(p)
const same = (a: Pick | null, b: Pick | null) => key(a) === key(b)
const isSet = (x: Power) => x.id.startsWith('set.')
const power = (p: Pick | null) => (p?.kind === 'power' ? app.game.powers().find((x) => x.id === p.id) : undefined)
const dark = (id: string) => DARK_STARS.find((d) => d.id === id)!

/** In free play: where a constellation belongs, among those of the phase or with the ones behind it. */
const behind = (con: string) => CON[con].phase < app.game.s.phase
const starsOf = (con: string) => CON[con].fx.map((_, i): Pick => ({ kind: 'star', con, i }))
/** What free play's switch for everything in a tab controls. */
const everyCon = (tab: Tab) => CONSTELLATIONS.filter((c) => app.game.starState(c.id, 0) && behind(c.id) === (tab === 'archive')).map((c) => c.id)

/** The tabs there are. A new player has only stars, and no need for tabs. */
function tabs() {
  const g = app.game
  const some = g.finished.length > 0 || g.s.swallowed.length > 0 || g.s.phase > 2
  return TABS.filter(({ id }) => id === 'stars' || id === ui.tab || (id === 'sets' ? g.powers().some(isSet) : id === 'archive' && g.free ? g.s.phase > 2 : some))
}

/** What a tab lists, in order. The second star of a double comes after the first, once it is selected on the map. */
function sections(tab = ui.tab): { title: string; picks: Pick[] }[] {
  const list = listed(tab)
  const p = skyMap().picked
  if (p?.kind !== 'twin' || home(p) !== tab) return list
  const star = starFor(p)
  if (!list.some((x) => x.picks.some((q) => same(q, star)))) return [{ title: '', picks: [p] }, ...list]
  return list.map((x) => ({ ...x, picks: x.picks.flatMap((q) => (same(q, star) ? [q, p] : [q])) }))
}
/** The star that is part of the game, for the second star of a double. */
const starFor = (p: Pick): Pick => (p.kind === 'twin' ? { ...p, kind: 'star' } : p)
function listed(tab: Tab): { title: string; picks: Pick[] }[] {
  const g = app.game
  const s = g.s
  if (tab === 'powers' || tab === 'sets') {
    const list = g.powers().filter((x) => isSet(x) === (tab === 'sets'))
    if (tab === 'sets') list.reverse()
    return list.map((x) => ({ title: x.id, picks: x.options.map((_, k): Pick => ({ kind: 'power', id: x.id, k })) }))
  }
  const byPhase = (cons: string[], picks: (con: string) => Pick[]) => {
    const out: { title: string; picks: Pick[] }[] = []
    for (const id of cons) {
      const title = CON[id].dream ? 'Dreams' : PHASES[CON[id].phase as PhaseId].name
      const at = out.find((x) => x.title === title) ?? out[out.push({ title, picks: [] }) - 1]
      at.picks.push(...picks(id))
    }
    return out.filter((x) => x.picks.length)
  }
  const newest = [...CONSTELLATIONS].sort((a, b) => b.phase - a.phase).map((c) => c.id)
  if (g.free) {
    const cons = tab === 'stars' ? everyCon(tab) : newest.filter((id) => everyCon(tab).includes(id))
    return [{ title: '', picks: [{ kind: 'all' }] }, ...byPhase(cons, (id) => [{ kind: 'con', id }, ...(ui.open === id ? starsOf(id) : [])]).map((x) => (tab === 'stars' ? { ...x, title: '' } : x))]
  }
  const stars = g.goals().flatMap((x) => (x.kind === 'star' ? [x] : [])).sort((a, b) => a.cost - b.cost)
  const food = s.phase === 10 ? g.edible() : []
  if (tab === 'archive') {
    const open = new Set(stars.map((x) => `${x.con}.${x.i}`))
    const done = (con: string) => starsOf(con).filter((p) => p.kind === 'star' && g.rank(`${con}.${p.i}`) && !open.has(`${con}.${p.i}`))
    return [
      ...byPhase(newest, (id) => (g.complete(id) ? (food.includes(id) ? [] : [{ kind: 'con', id }, ...(ui.open === id ? done(id) : [])]) : done(id))),
      ...(s.dark.length ? [{ title: 'Dark stars', picks: s.dark.map((id): Pick => ({ kind: 'dark', id })) }] : []),
    ]
  }
  const list: { title: string; picks: Pick[] }[] = [
    { title: '', picks: stars.map(({ con, i }): Pick => ({ kind: 'star', con, i })) },
    { title: 'Dark stars', picks: s.cycle > 1 ? DARK_STARS.filter((d) => g.darkOpen(d.id)).map((d): Pick => ({ kind: 'dark', id: d.id })) : [] },
    { title: 'Give to the dark', picks: food.map((id): Pick => ({ kind: 'con', id })) },
    { title: 'Next phase', picks: g.gate() && s.phase > 1 ? [{ kind: 'gate' }] : [] },
  ]
  return list.filter((x) => x.picks.length)
}
const rows = (tab = ui.tab) => sections(tab).flatMap((x) => x.picks)
/** Where something is listed. */
function home(p: Pick): Tab {
  if (p.kind === 'twin') return home(starFor(p))
  if (p.kind === 'power') return p.id.startsWith('set.') ? 'sets' : 'powers'
  if (p.kind === 'all') return ui.tab
  if (p.kind === 'gate') return 'stars'
  if (app.game.free && p.kind !== 'dark') return behind(p.kind === 'con' ? p.id : p.con) ? 'archive' : 'stars'
  return listed('stars').some((x) => x.picks.some((q) => same(q, p))) ? 'stars' : 'archive'
}

function close() {
  app.sky = false
  redraw()
}
/** Tie the waiting constellation to this one. Returns false if none is waiting. */
function knot(p: Pick): boolean {
  if (!ui.tie || (p.kind !== 'star' && p.kind !== 'con')) return false
  const to = p.kind === 'star' ? p.con : p.id
  const why = app.game.filamentBlock(ui.tie, to)
  if (why) toast('Can’t tie these together', why)
  else app.game.tie(ui.tie, to)
  ui.tie = null
  redraw()
  return true
}
/** Select something. From the list or by keys, the map goes there too. */
function choose(p: Pick | null, onMap = false) {
  const g = app.game
  const m = skyMap()
  // A new power has been seen once the player moves on from it.
  const was = power(m.picked)
  if (was && !same(p, m.picked)) g.see([was])
  if (p) {
    ui.tab = home(p)
    if ((p.kind === 'star' || p.kind === 'twin') && !rows().some((x) => same(x, starFor(p)))) ui.open = p.con
  }
  ui.last[ui.tab] = p
  ui.onMap = onMap
  pickedAt = performance.now()
  m.select(p, !onMap)
  redraw()
}
/** The option in use, to begin with. */
const inForce = (x: Power): Pick => ({ kind: 'power', id: x.id, k: Math.max(0, x.side) })
/** Where to begin: the cheapest star. */
function first(): Pick | null {
  const all = rows('stars')
  return all.find((p) => p.kind === 'star') ?? all.find((p) => p.kind === 'gate') ?? all[0] ?? null
}
/** To another tab, where it was left. */
function turn(tab: Tab) {
  const g = app.game
  const was = ui.last[tab]
  const all = rows(tab)
  const fresh = g.unseen().find((x) => isSet(x) === (tab === 'sets'))
  const list = g.powers().filter((x) => isSet(x) === (tab === 'sets'))
  const start = tab === 'stars' ? all.find((p) => p.kind === 'star') ?? all[0] : tab === 'archive' ? all[0] : fresh ? inForce(fresh) : list.length ? inForce(tab === 'sets' ? list.at(-1)! : list[0]) : null
  ui.tab = tab
  choose((!fresh && was && all.some((p) => same(p, was)) ? was : start) ?? null)
  ui.tab = tab
  redraw()
}
/** The star map, at a new power. */
export function openPowers() {
  const x = app.game.unseen()[0]
  app.view = null
  app.sky = true
  if (x) choose(inForce(x))
  redraw()
}

/** Buy a star. From the list, the selection keeps its place there, so that whatever comes to the top can be bought next. */
function light(con: string, i: number) {
  const p: Pick = { kind: 'star', con, i }
  const all = () => rows('stars').filter((x) => x.kind === 'star')
  const at = all().findIndex((x) => same(x, p))
  if (!app.game.buy(`${con}.${i}`)) return
  if (ui.onMap || at < 0) return choose(p, ui.onMap)
  const now = all()
  choose(now[Math.min(at, now.length - 1)] ?? first())
}
function use(x: Power, k: number) {
  if (k === x.side) return
  const secs = skyMap().fuse(x.id, () => app.game.choose(x.id, k))
  // It hisses along the lines, and lands on a chord.
  if (secs) for (let i = 0; i < 9; i++) app.sound.note(k + i, { vol: 0.09 + 0.02 * i, dur: 0.35, delay: (secs * i) / 9 })
  app.sound.note(4 + 3 * Math.max(0, k), { vol: 0.4, delay: secs })
  redraw()
}
/** Free play: which of these are on. */
const lit = (ids: string[]) => ids.filter((id) => app.game.isOn(id)).length
function flip(ids: string[]) {
  const on = lit(ids) < ids.length
  app.game.flip(ids, on)
  app.sound.note(on ? 6 : 1, { vol: 0.35 })
  redraw()
}

/** What Enter and the button at the foot of the list do with whatever is selected. */
interface Act { name: string; price?: string; wait?: string; can: boolean; go: () => void; careful?: boolean }
function act(p: Pick | null): Act | null {
  const g = app.game
  const s = g.s
  if (g.free && p && (p.kind === 'star' || p.kind === 'con' || p.kind === 'all')) {
    const ids = p.kind === 'all' ? everyCon(ui.tab) : [p.kind === 'star' ? `${p.con}.${p.i}` : p.id]
    return { name: `Turn ${p.kind === 'all' ? 'all ' : ''}${lit(ids) < ids.length ? 'on' : 'off'}`, can: true, go: () => flip(ids) }
  }
  const cost = (c: number) => ({ price: num(c, s.settings.sci), can: s.energy >= c, wait: s.energy < c && g.rate() > 0 ? soon(g.wait(c)) : undefined })
  switch (p?.kind) {
    case 'star': {
      const id = `${p.con}.${p.i}`
      if (g.maxed(id) || g.asleep(p.con) || s.swallowed.includes(p.con) || !g.starState(p.con, p.i)) return null
      return { name: g.rank(id) ? 'Brighten' : 'Light', ...cost(g.cost(id)), go: () => light(p.con, p.i) }
    }
    case 'gate': {
      const gate = g.gate()
      if (!gate) return null
      const go = () => void (g.openGate() && close())
      return gate.ready ? { name: gate.name, ...cost(gate.cost), go, careful: true } : { name: gate.name, can: false, go }
    }
    case 'dark': {
      const d = dark(p.id)
      if (s.dark.includes(p.id)) return null
      return { name: 'Remember', price: `${d.cost} ${d.cost === 1 ? 'echo' : 'echoes'}`, can: s.echoes >= d.cost, go: () => { g.buyDark(p.id); choose(first()) }, careful: true }
    }
    case 'power': {
      const x = power(p)
      if (!x) return null
      if (x.side !== p.k) return { name: 'Use this power', can: true, go: () => use(x, p.k) }
      return g.free ? { name: 'Turn off', can: true, go: () => use(x, -1) } : null
    }
    case 'con':
      if (s.phase !== 10 || !g.edible().includes(p.id)) return null
      return { name: 'Let it fall', ...cost(g.swallowCost()), careful: true, go: () => {
        if (!g.swallow(p.id)) return toast('Not yet', 'Give up the other constellations first.')
        choose(rows('stars').find((x) => x.kind === 'con') ?? first())
      } }
  }
  return null
}
function press(repeat = false) {
  const p = skyMap().picked
  if (!p) return choose(first())
  if (knot(p)) return
  const a = act(p)
  if (!a && p.kind === 'con') return unfold(p.id)
  // Holding or hammering the key lights star after star, but the rest deserves a moment.
  if (a?.can && !(a.careful && (repeat || performance.now() - pickedAt < 350))) a.go()
}

/** Enter on a finished constellation lists its stars. */
function unfold(id: string, on = ui.open !== id) {
  ui.open = on ? id : null
  redraw()
}
/** Left and right: open and close a constellation, or else go to the next tab. */
function sideways(by: number) {
  const p = skyMap().picked
  if (p?.kind === 'con' && !(app.game.s.phase === 10 && act(p)?.price) && (ui.open === p.id) === by < 0) return unfold(p.id, by > 0)
  if (p?.kind === 'star' && by < 0 && ui.open === p.con && rows().some((x) => x.kind === 'con' && x.id === p.con)) {
    unfold(p.con, false)
    return choose({ kind: 'con', id: p.con })
  }
  const all = tabs()
  const to = all[all.findIndex((x) => x.id === ui.tab) + by]
  if (to) turn(to.id)
}

const STEP: Record<string, [number, number]> = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }

/** Keys while the sky is open. Returns true if the key was used. */
export function skyKey(e: KeyboardEvent): boolean {
  const m = skyMap()
  const way = STEP[e.code]
  if (way && (e.code.startsWith('Key') || !app.game.starCount)) {
    const p = m.toward(...way)
    if (p) choose(p)
  } else if (way?.[0]) sideways(way[0])
  else if (way) {
    const all = rows()
    const at = all.findIndex((p) => same(p, m.picked))
    choose(at < 0 ? all[0] ?? null : all[Math.max(0, Math.min(all.length - 1, at + way[1]))])
  } else if (e.code === 'Enter' || e.code === 'Space') press(e.repeat)
  else if (e.code === 'Escape' && ui.tie) {
    ui.tie = null
    redraw()
  } else if (e.code === 'Equal' || e.code === 'NumpadAdd') m.nearer(1.4)
  else if (e.code === 'Minus' || e.code === 'NumpadSubtract') m.nearer(1 / 1.4)
  else if (e.code === 'Digit0' || e.code === 'Numpad0') m.frame()
  else return false
  return true
}

export function SkyView() {
  useLive(4)
  const g = app.game
  const s = g.s
  const m = skyMap()
  const side = wide()
  const pick = m.picked
  // The first light of all is met alone.
  const list = g.free || g.starCount > 0 || !!pick
  m.inset = {
    left: side && list ? Math.min(374, innerWidth * 0.46) * zoom() : 0,
    bottom: !side && list ? innerHeight * 0.52 : 0,
  }
  useEffect(() => {
    m.onHover = redraw
    m.onTap = (p) => {
      // A second tap does what the button does, without leaving the map.
      if (knot(p) || !same(p, m.picked) || !act(p)?.can) return choose(p, true)
      ui.onMap = true
      press()
    }
    m.onMark = (p) => {
      knot(p)
      choose(p)
    }
    app.host.overlay = m
    m.open()
    // At the top of the stars, unless it was the powers that were asked for, or something on the map is still selected.
    if ((g.free || g.starCount) && !(m.picked && (ui.onMap || power(m.picked)) && rows().some((p) => same(p, m.picked)))) choose(first())
    return () => {
      const x = power(m.picked)
      if (x) g.see([x])
      app.host.overlay = null
      m.hover = null
      ui.tie = null
    }
  }, [])

  return (
    <div class="sky">
      <header class="sky-top">
        <Button kind="quiet" onClick={close} label="Back to the game" title="Back (E)"><I.Back /> <Key pad="back" /></Button>
        <div>
          {g.free ? <b>Free play</b> : <>
          <b class="price">{num(s.energy, s.settings.sci)}</b>
          <span class="note"> {num(g.rate() * (g.auto ? g.pace() : 1), s.settings.sci)}/s{s.cycle > 1 ? ` · ${s.echoes} ${s.echoes === 1 ? 'echo' : 'echoes'}` : ''}</span>
          </>}
        </div>
      </header>
      <div class="sky-zoom">
        <Key pad="rightStick" />
        <Button kind="quiet" onClick={() => m.nearer(1 / 1.4)} label="Zoom out" title="Zoom out (−)"><I.Minus /></Button>
        <Button kind="quiet" onClick={() => m.nearer(1.4)} label="Zoom in" title="Zoom in (+)"><I.Plus /></Button>
        <Button kind="quiet" onClick={() => m.frame()} label="Show everything within reach" title="Show everything within reach (0)"><I.Fit /></Button>
      </div>
      {list ? <Menu pick={pick} /> : <p class="hint sky-hint"><Key pad="confirm" /> Touch the light.</p>}
      {ui.tie && <p class="hint sky-hint"><Key pad="confirm" /> Tie a finished constellation to {SKY[ui.tie].name}. <Button kind="quiet" onClick={() => { ui.tie = null; redraw() }}>Cancel <Key pad="back" /></Button></p>}
      {m.hover && <Tip {...m.hover} />}
    </div>
  )
}

function Menu({ pick }: { pick: Pick | null }) {
  const g = app.game
  const a = act(pick)
  const more = pick ? extras(pick) : []
  const all = tabs()
  /** How many things can be bought, or powers have not been looked at. */
  const waiting = (id: Tab) => (id === 'powers' || id === 'sets' ? g.unseen().filter((x) => isSet(x) === (id === 'sets')).length : id === 'stars' && !g.free ? rows('stars').filter((p) => act(p)?.can).length : 0)
  const list = sections()
  const cards = ui.tab === 'powers' || ui.tab === 'sets'
  return (
    <nav class="menu" aria-label="Star map">
      {all.length > 1 && (
        <div class="menu-tabs" role="tablist">
          {all.map(({ id, name, icon: Icon }) => (
            <button key={id} type="button" role="tab" aria-selected={ui.tab === id} aria-label={waiting(id) ? `${name}, ${waiting(id)} ${id === 'stars' ? 'within reach' : 'new'}` : name} onClick={() => turn(id)}>
              <Icon />{name}
              {waiting(id) > 0 && <em>{waiting(id)}</em>}
            </button>
          ))}
          <Key k="Tab" pad={['leftShoulder', 'rightShoulder']} />
        </div>
      )}
      <div class="menu-body" key={ui.tab}>
        {cards && <p class="note">{ui.tab === 'sets' ? `One for each phase behind you.${g.free ? '' : ' They last for the rest of this life.'}` : list.length ? `One from each constellation.${g.free ? '' : ' They last for this phase.'}` : `${g.free ? 'Turn on every star of' : 'Finish'} a constellation to choose its power.`}</p>}
        {list.map(({ title, picks }) => cards ? <Powers key={title} x={power(picks[0])!} pick={pick} /> : (
          <section key={title}>
            {title && <h3>{title}</h3>}
            {picks.map((p) => <Row key={key(p)} p={p} on={same(p, pick)} />)}
          </section>
        ))}
      </div>
      <footer>
        {more.length > 0 && <div class="wrap"><Key pad="view" />{more}</div>}
        <div class="menu-act">
          {/* It stays where it is, so that one star after another can be lit without moving the mouse. */}
          <button type="button" class="btn main" disabled={!a?.can} onClick={() => { ui.onMap = false; press() }}>
            <span>{a ? a.name : pick?.kind === 'power' ? 'In use' : pick?.kind === 'twin' ? 'Just a star to look at' : pick ? 'Lit' : 'Nothing selected'}</span>
            {a?.price && <b>{a.price}</b>}
            {a && <Key k="Enter" pad="confirm" />}
          </button>
          <SavedTime />
        </div>
      </footer>
    </nav>
  )
}

/** Keeps the row that is selected in sight. */
function useSight<T extends HTMLElement>(on: boolean) {
  const ref = useRef<T>(null)
  useEffect(() => { if (on) ref.current?.scrollIntoView({ block: 'nearest' }) }, [on])
  return ref
}

const Pips = ({ rank, of }: { rank: number; of: number }) =>
  of > 1 ? <span class="pips" aria-label={`Brightness ${rank} of ${of}`}>{Array.from({ length: of }, (_, k) => <i key={k} class={k < rank ? 'on' : ''} />)}</span> : null
const Fold = ({ on }: { on: boolean }) => <span class={`fold ${on ? 'on' : ''}`} aria-hidden="true">›</span>

function Row({ p, on }: { p: Pick; on: boolean }) {
  const ref = useSight<HTMLButtonElement>(on)
  const g = app.game
  const s = g.s
  const a = act(p)
  let name: ComponentChildren
  let text: ComponentChildren
  let end: ComponentChildren = !g.free && a?.price && <>{a.price}{a.wait && <small>{a.wait}</small>}</>
  switch (p.kind) {
    case 'star': {
      const id = `${p.con}.${p.i}`
      const rank = g.rank(id)
      name = <>{SKY[p.con].stars[p.i].name}{!g.free && <Pips rank={rank} of={parse(CON[p.con].fx[p.i]).ranks} />}</>
      text = s.swallowed.includes(p.con) ? 'Given to the dark. Its weight stays with you.' : g.asleep(p.con) ? `Kept from your last life. It wakes in ${PHASES[CON[p.con].phase as PhaseId].name}.` : effects(id, g.free ? parse(CON[p.con].fx[p.i]).ranks : a ? 1 : rank)
      if (s.reflected.includes(id)) text = <>{text} · reflected</>
      break
    }
    case 'twin':
      name = TWINS[`${p.con}.${p.i}`].name
      text = TWINS[`${p.con}.${p.i}`].text
      break
    case 'all':
      name = ui.tab === 'archive' ? 'All earlier stars' : 'All stars'
      break
    case 'gate': {
      const gate = g.gate()!
      name = gate.name
      text = <>{on && <i class="story">{gate.text}</i>}{gate.ready ? gate.gives : 'Light every star here and make it as bright as it gets'}</>
      break
    }
    case 'dark':
      name = dark(p.id).name
      text = dark(p.id).text
      break
    case 'con':
      name = SKY[p.id].name
      if (g.free) text = s.swallowed.includes(p.id) ? 'Given to the dark' : ''
      else text = a ? <>Mass {mult(g.swallowGain(p.id))}. Its weight stays.</> : on && <i class="story">{CON[p.id].title}</i>
      if (!a || g.free) end = <Fold on={ui.open === p.id} />
  }
  const click = () => {
    knot(p)
    choose(p)
    if (p.kind === 'con' && (!a || g.free)) unfold(p.id)
    else if (g.free) press()
  }
  const look = `menu-row ${p.kind} ${on ? 'on' : ''} ${(p.kind === 'star' || p.kind === 'twin') && ui.open === p.con && rows().some((x) => x.kind === 'con' && x.id === p.con) ? 'kid' : ''}`
  const body = <><span><b>{name}</b>{text && <small>{text}</small>}</span>{end && <em>{end}</em>}</>
  if (!g.free || p.kind === 'twin') return <button ref={ref} class={`${look} ${a?.can ? 'can' : ''}`} aria-pressed={on} onClick={click}>{body}</button>
  const ids = p.kind === 'all' ? everyCon(ui.tab) : [p.kind === 'star' ? `${p.con}.${p.i}` : (p as { id: string }).id]
  const n = p.kind === 'con' && !lit(ids) ? CON[p.id].fx.filter((_, i) => g.isOn(`${p.id}.${i}`)).length && !s.swallowed.includes(p.id) : lit(ids)
  return (
    <div class={`${look} ${n ? 'can' : ''}`}>
      <button ref={ref} class="menu-main" aria-pressed={on} onClick={click}>{body}</button>
      <button class="switch" role="switch" aria-checked={lit(ids) === ids.length} aria-label={`${typeof name === 'string' ? name : 'Star'}, on or off`} data-some={!!n && lit(ids) < ids.length || undefined} onClick={() => { choose(p); press() }} />
    </div>
  )
}

/** What an option comes to right now, where that changes by itself. */
function now(list: Effect[], strength: number): string {
  const e = list.find((x) => 'stat' in x && x.per)
  if (!e || !('stat' in e) || e.op !== '*') return ''
  return `now +${Math.round((e.v - 1) * app.game.driver(e.per!) * strength * 100)}%`
}

export const Sign = ({ id, k }: { id: string; k: number }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={outline(EMBLEMS[id][k].icon)} /></svg>
)

/** A power and everything it could be. */
function Powers({ x, pick }: { x: Power; pick: Pick | null }) {
  const fresh = app.game.unseen().some((y) => y.id === x.id)
  return (
    <section class="powers">
      <h3>{isSet(x) ? PHASES[+x.id.slice(4) as PhaseId].name : SKY[x.id].name}{fresh && <em class="new">New</em>}</h3>
      {x.options.map((_, k) => <Option key={k} x={x} k={k} on={same(pick, { kind: 'power', id: x.id, k })} />)}
    </section>
  )
}
function Option({ x, k, on }: { x: Power; k: number; on: boolean }) {
  const ref = useSight<HTMLButtonElement>(on)
  const o = x.options[k]
  const more = now(o, x.strength) || (x.shifts[k] ? 'Changes with each phase' : '')
  return (
    <button
      ref={ref} type="button" class={`power ${x.side === k ? 'used' : ''} ${on ? 'on' : ''}`} style={{ '--c': rgbCss(EMBLEMS[x.id][k].color) }} aria-pressed={x.side === k}
      onClick={() => { choose({ kind: 'power', id: x.id, k }); if (x.side !== k || app.game.free) act({ kind: 'power', id: x.id, k })?.go() }}
    >
      <i><Sign id={x.id} k={k} /></i>
      <span>{o.map((e, j) => <b key={j}>{describe(e, 1, x.strength)}</b>)}{more && <small>{more}</small>}</span>
    </button>
  )
}

/** What a star would do, without selecting it. */
function Tip({ pick, sx, sy }: { pick: Pick; sx: number; sy: number }) {
  const g = app.game
  const z = zoom()
  const a = act(pick)
  const [title, text] =
    pick.kind === 'gate' ? [g.gate()?.name, g.gate()?.gives]
    : pick.kind === 'dark' ? [dark(pick.id).name, dark(pick.id).text]
    : pick.kind === 'power' ? [PHASES[+pick.id.slice(4) as PhaseId].name, power(pick)?.options[pick.k].map((e) => describe(e)).join(', ')]
    : pick.kind === 'star' ? [SKY[pick.con].stars[pick.i].name, effects(`${pick.con}.${pick.i}`)]
    : pick.kind === 'twin' ? [TWINS[`${pick.con}.${pick.i}`].name]
    : []
  const left = sx / z + 250 > innerWidth / z
  return (
    <div class="tip" style={{ top: `${sy / z + 14}px`, ...(left ? { right: `${(innerWidth - sx) / z + 14}px` } : { left: `${sx / z + 14}px` }) }}>
      <b>{title}</b><span>{text}</span>{a?.price && <span class="price">{a.price}</span>}
      {a?.can && same(pick, skyMap().picked) && <span class="note">Click again to {pick.kind === 'star' ? a.name.toLowerCase() : pick.kind === 'power' ? 'use it' : 'open'}</span>}
    </div>
  )
}

const effects = (id: string, rank = 1) => {
  const [con, i] = id.split('.')
  return parse(CON[con].fx[+i]).options[0].map((e) => describe(e, rank)).join(', ')
}

/** Income grows by far more than this estimate knows, so a long one says nothing useful. */
const soon = (s: number) => (s < 20 * 86400 ? `in ${time(Math.max(1, s))}` : 'still far off')

/** What later lives can do with a star or a constellation. */
function extras(p: Pick): ComponentChildren[] {
  const g = app.game
  const s = g.s
  const out: ComponentChildren[] = []
  if (p.kind !== 'star' && p.kind !== 'con') return out
  const con = p.kind === 'star' ? p.con : p.id
  if (s.swallowed.includes(con)) return out
  const id = p.kind === 'star' ? `${con}.${p.i}` : ''
  if (id && s.dark.includes('far') && g.rank(id) > 0 && !s.reflected.includes(id) && g.reflectable(id))
    out.push(<Button key="reflect" disabled={s.shadow < g.reflectCost()} onClick={() => { g.reflect(id); redraw() }}>Reflect · {num(g.reflectCost())} shadow</Button>)
  if (!g.finished.includes(con)) return out
  /** One of a few places to give a constellation. */
  const place = (list: string[], most: number, on: string, off: string, go: () => void) => (
    <Button key={off} on={list.includes(con)} kind={list.includes(con) ? 'main' : ''} disabled={!list.includes(con) && list.length >= most} onClick={() => { go(); redraw() }}>{list.includes(con) ? on : off} · {list.length}/{most}</Button>
  )
  if (s.dark.includes('ascend')) out.push(place(s.ascendant, Math.floor(g.stat('ascend')), 'Ascendant', 'Raise', () => g.toggleAscendant(con)))
  if (s.dark.includes('filaments')) out.push(<Button key="tie" onClick={() => { ui.tie = con; redraw() }}>Tie · {s.filaments.length}/{Math.floor(g.stat('filaments'))}</Button>)
  if (s.dark.includes('white')) out.push(place(s.keep, Math.floor(g.stat('keep')), 'Stays lit', 'Keep lit', () => g.toggleKeep(con)))
  return out
}
