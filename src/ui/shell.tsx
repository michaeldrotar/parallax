import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import type { Page } from '../phases/page'
import { num, time } from '../core/format'
import { BRIEF } from '../core/game'
import { pagesOf } from '../phases'
import { rgbCss } from '../gfx/gfx'
import { PHASES } from '../scenes/scene'
import { amount, app, redraw, show, toggleSky, useLive, wide, zoom, type View } from './app'
import { DevBar } from './dev'
import { EXPLAINED, goHome, visit } from './director'
import { Dream } from './dream'
import { Guide } from './guide'
import { missing } from './achievements'
import { Journal, newPlaces } from './journal'
import { Rush, SavedTime } from './saved'
import { Settings } from './settings'
import { SkyView } from './skyview'
import { toggleMute } from './keys'
import { Button, Close, Modal, Tabs } from './kit'
import { notice } from './online'
import * as I from './icons'
import { Key, Words } from './key'
import { GUIDE } from '../data/guide'

/** Keep the scene clear of whatever is docked over it. */
function useFree(panel: boolean) {
  useEffect(() => {
    const f = () => {
      const w = innerWidth
      const h = innerHeight
      const side = wide()
      const flat = side && h <= 500
      app.host.free = flat
        ? { left: 0, top: 8, right: panel ? w - Math.min(372, w * 0.45) - 16 : w - 150, bottom: h - 8 }
        : {
            left: 0,
            top: side ? 24 : 92,
            right: side && panel ? w - 392 * zoom() : w,
            bottom: side ? h - 108 * zoom() : panel ? h - Math.min(h * 0.56, 520) : h - 92,
          }
    }
    f()
    addEventListener('resize', f)
    return () => removeEventListener('resize', f)
  }, [panel])
}

export function Shell() {
  useLive(5)
  const g = app.game
  const s = g.s
  const info = PHASES[s.phase]
  const pages = pagesOf(g)
  const open = app.view === 'panel' && pages.length > 0 && !app.sky
  useFree(open)
  const awake = g.free || s.phase > 1 || (s.count.hits ?? 0) >= 2
  const affordable = useAffordable()
  const x = g.auto ? g.engine() : null
  const mat = x?.e.material
  const gate = g.gate()
  const now = g.now()
  // What free play has saved for the player's own game so far.
  const waited = g.home && g.home.phase >= 4 ? (now - g.home.last) / 1000 : 0
  const seen = `guide${s.phase}`
  useEffect(() => {
    if (s.phase < EXPLAINED || s.count[seen]) return
    // After the arrival has been watched, and only over the scene itself.
    let calm = 0
    const t = setInterval(() => {
      if (app.line || app.view || app.sky || app.away || app.hush || performance.now() < app.quiet || app.place !== s.phase) return void (calm = 0)
      // The court simply carries on. Later phases fade in first.
      if (++calm < (s.phase < 5 ? 3 : 8)) return
      clearInterval(t)
      if (!s.count[seen]) show('guide')
    }, 400)
    return () => clearInterval(t)
  }, [s.phase, g])
  app.host.covered = (!!app.view && app.view !== 'panel') || !!app.away || !!app.ask
  // While playing, the feat that is closest.
  const feat = g.playRate > 1.5 ? g.feats().filter((f) => f.have < f.goal).sort((a, b) => b.have / b.goal - a.have / a.goal)[0] : null
  // In free play, what is still to be earned here.
  const left = g.free ? missing(g, s.phase).slice(0, 3) : []
  if (app.hush) return <Line />
  const Ask = app.ask?.view
  const sky = () => (
    <button class={`big ${affordable > 0 ? 'ready' : ''}`} onClick={toggleSky}>
      <I.Star /> {s.phase === 1 && g.starCount === 0 ? 'Look up' : 'Star map'}
      {affordable > 0 && <em>{affordable}</em>}
      <Key k="E" pad="top" />
    </button>
  )
  return (
    <div class={`shell ${app.keyed || app.pad !== null ? 'keyed' : ''} ${app.pad !== null ? 'padded' : ''} ${app.sky ? 'in-sky' : performance.now() < app.quiet ? 'quiet' : ''}`} style={{ '--tint': rgbCss(info.tint) }}>
      {g.free && <div class="hud"><h2>{info.name}</h2><div class="sub">Free play</div>
        {left.map((f) => <div class="sub feat-now" key={f.id}><I.Star /> {f.text}{f.goal > 1 && ` · ${num(f.have(g))}`}</div>)}
        <div class="buffs"><Notice /></div>
      </div>}
      {awake && !g.free && (
        <div class="hud" data-tour="energy">
          <div class="energy">{amount(s.energy)}</div>
          <div class="sub">
            <span>{amount(g.rate() * (g.auto ? g.pace() : 1))}/s</span>
            {g.playRate > 1.5 && <span class="flow" title="Extra progress from playing">×{Math.round(1 + g.playRate)} by hand</span>}
          </div>
          {mat && <div class="sub mat">{amount(mat.amount(x!.l))} {mat.name.toLowerCase()}</div>}
          {feat && <div class="sub feat-now"><I.Star /> {feat.text} · {amount(feat.have)}</div>}
          {gate && gate.ready && s.phase > 1 && (
            <div class="gateline" title={gate.name}>
              <i style={{ width: `${Math.min(100, (100 * Math.log10(1 + s.energy)) / Math.log10(1 + gate.cost))}%` }} />
            </div>
          )}
          <div class="buffs">
            {app.warn && <span class="bad">{app.warn}</span>}
            <Notice />
            {s.crossed && <span>Far side · {amount(s.shadow)} shadow</span>}
          </div>
        </div>
      )}
      {awake && (
        <nav class="corner">
          <Key pad="view" />
          {s.cycle > 1 && <Corner view="dream" name="Dream" hot="N" icon={<I.Moon />} />}
          <Corner view="guide" name="Help" hot="H" icon={<I.Help />} />
          <Corner view="journal" name="Journal" hot="J" icon={<I.Book />} fresh={newPlaces()} />
          <Corner view="settings" name="Settings" hot="Esc" icon={<I.Gear />} />
        </nav>
      )}
      {!app.sky && (
        <nav class="dock">
          {(g.conOpen('Lyr') || s.phase > 1) && sky()}
          {pages.length > 0 && <button class={`big ${open ? 'on' : ''}`} aria-expanded={open} onClick={() => show('panel')}><I.Ring /> {info.panelName} <Key k="R" pad={open ? [] : 'left'} /></button>}
          <SavedTime />
          {g.home && (
            <button class="big" onClick={goHome} title={`Back to ${PHASES[g.home.phase].name} (B)`}>
              <I.Back /> {innerWidth < 900 ? 'Back' : <span>Back to {PHASES[g.home.phase].name}{waited >= BRIEF && <small>{time(waited)} saved</small>}</span>} <Key k="B" />
            </button>
          )}
        </nav>
      )}
      {app.place !== s.phase && !app.sky && <button class="big return" onClick={() => visit(s.phase)}><I.Back /> Back to {info.name}</button>}
      {open && <Panel title={info.name} pages={pages}><SavedTime />{sky()}</Panel>}
      {app.sky && <SkyView />}
      {!Ask && app.view === 'journal' && <Journal />}
      {!Ask && app.view === 'settings' && <Settings />}
      {!Ask && app.view === 'dream' && <Dream />}
      {!Ask && app.view === 'guide' && <Guide />}
      {app.away && !Ask && <Welcome />}
      {Ask && <Ask />}
      <Quiet />
      <Line />
      <Hint />
      <Toast />
      <Rush />
      {app.dev && <DevBar />}
    </div>
  )
}

/** How it stands with the player's account, if there is something to say. */
function Notice() {
  const now = notice()
  return <span class={`notice ${now?.calm ? '' : 'bad'}`} role="status">{now?.text}</span>
}

/** A corner button: what it opens, in a word, and its key. */
function Corner({ view, name, hot, icon, fresh }: { view: View; name: string; hot: string; icon: ComponentChildren; fresh?: boolean }) {
  return <button class="icon" data-first={view === 'guide' || undefined} onClick={() => show(view)} aria-label={fresh ? `${name}, something new` : name}>{icon}<span>{name}</span><Key k={hot} pad={view === 'settings' ? 'menu' : []} />{fresh && <em>1</em>}</button>
}

/** The player has worked something in the panel. */
const moved = () => void app.game.s.moves++

/** What a phase has to build and tend, a page at a time. */
function Panel({ title, pages, children }: { title: string; pages: Page[]; children: ComponentChildren }) {
  const g = app.game
  const { l } = g.engine()!
  const at = pages.find((p) => p.id === app.pages[g.s.phase]) ?? pages[0]
  return (
    <aside class="panel" aria-label={title}>
      <header>
        <h2>{title}</h2>
        <span class="row">{children}<Close /></span>
      </header>
      {pages.length > 1 && <Tabs label={title} at={at.id} go={(id) => { app.pages[g.s.phase] = id; redraw() }} tabs={pages.map((p) => ({ id: p.id, name: p.name, badge: p !== at && p.ready?.(g, l) }))} />}
      <div class="body" key={at.id} onClickCapture={moved} onInputCapture={moved}><at.view g={g} l={l} /></div>
    </aside>
  )
}

/** How many things wait in the star map: stars to light and powers to choose. Counted twice a second. */
function useAffordable() {
  const g = app.game
  const ref = useRef({ t: 0, n: 0 })
  const now = performance.now()
  if (now - ref.current.t > 400) ref.current = { t: now, n: g.affordable().length + g.unseen().length + (gateReady() ? 1 : 0) }
  return ref.current.n
}
const gateReady = () => {
  const x = app.game.gate()
  return !!x && x.ready && app.game.s.energy >= x.cost
}

/** Says why nothing can be heard, until the browser allows it. Any click or key does. */
function Quiet() {
  if (app.game.own.settings.mute) return <button class={`mute ${app.sky ? 'low' : ''}`} onClick={toggleMute}><I.Mute /> Muted <Key k="M" /></button>
  if (performance.now() < 1500 || !app.sound.blocked) return null
  return <button class={`mute ${app.sky ? 'low' : ''}`}><I.Mute /> {matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click'} for sound</button>
}

function Line() {
  const l = app.line
  if (!l || (app.view && app.view !== 'panel') || app.away) return null
  return <p class="line" key={l.t} aria-live="polite">{l.text}</p>
}

function Hint() {
  const s = app.game.s
  const key = `hint${app.place}`
  const [seen, setSeen] = useState(0)
  const hint = app.host.scene?.hint
  const need = s.count[key] ?? 0
  useEffect(() => {
    if (need >= 3 || !hint) return
    const t = setTimeout(() => { s.count[key] = need + 1; setSeen(app.place) }, 9000)
    return () => clearTimeout(t)
  }, [app.place, !!hint])
  const text = app.pad === null ? hint : <Words text={GUIDE[app.place].pad} />
  // Shown on arrival, and again whenever the player seems to be wondering.
  if (app.host.speed > 1 || app.ask) return null
  const lost = app.host.idle > 14 && app.host.idle < 45
  if (lost && hint && !app.sky && !app.view && !app.line && app.game.playRate < 1) return <p class="hint">{text}</p>
  if (app.sky || app.view || need >= 3 || !hint || app.line || seen === app.place) return null
  return <p class="hint">{text}</p>
}

function Toast() {
  const t = app.toast
  if (!t) return null
  return <div class="toast" key={t.t} role="status"><b>{t.title}</b><span>{t.text}</span></div>
}

function Welcome() {
  const a = app.away!
  const close = () => { app.away = null; redraw() }
  return (
    <Modal title={app.game.s.cycle > 1 ? 'Still dreaming' : 'While you were away'} close={close}>
      {a.saved > 0 ? (
        <>
          <p class="haul">+{time(a.saved)} <small>saved</small></p>
          <p class="note">Hold <I.Forward /> <Key k="T" pad="leftTrigger" /> to speed up time and use it.</p>
        </>
      ) : (
        <>
          <p class="note">Time away · {time(a.real)}</p>
          <p class="haul">+{amount(a.energy)} <small>energy</small></p>
        </>
      )}
      <Button kind="main" onClick={close}>Continue</Button>
    </Modal>
  )
}
