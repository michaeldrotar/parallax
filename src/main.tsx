import './arrive'
import '@fontsource-variable/outfit'
import '@fontsource-variable/fraunces'
import { render } from 'preact'
import { openLoop } from 'stubworks/loop'
import { Sound } from './audio/sound'
import { fullRate, limitBehind } from './core/device'
import { Game } from './core/game'
import { jump } from './core/jump'
import { report } from './core/report'
import { clear, fresh, load, loadFree, store, unread, useSlot } from './core/save'
import { SKY } from './core/stars'
import type { PhaseId } from './core/types'
import { Gfx } from './gfx/gfx'
import { Host } from './scenes/host'
import { app, hear, redraw } from './ui/app'
import { follow } from './ui/counts'
import { direct, greet, toast } from './ui/director'
import { Elsewhere } from './ui/elsewhere'
import { press } from './ui/keys'
import { moveIn, watchOlder } from './ui/older'
import { startOnline } from './ui/online'
import { poll, putDown } from './ui/pad'
import { letGo, runSaved } from './ui/saved'
import { mine, sit } from './ui/seat'
import { Shell } from './ui/shell'
import './ui/style.css'
import './ui/glyph.css'

const q = new URLSearchParams(location.search)

// Not in the page itself, because arrive.ts may bring a player's wish not to be counted.
document.head.append(Object.assign(document.createElement('script'), { src: 'https://www.stayputgames.com/count.js' }))

function start() {
  const ui = document.getElementById('ui')!
  const view = document.getElementById('view') as HTMLCanvasElement
  let gfx: Gfx
  try {
    gfx = new Gfx(view, document.getElementById('over') as HTMLCanvasElement)
  } catch {
    report('game_error', { error: 'No graphics' })
    ui.innerHTML = '<p style="position:fixed;inset:0;display:grid;place-items:center;text-align:center;padding:2rem">Parallax Ascension couldn’t start. Check that WebGL 2 is enabled or try another browser.</p>'
    return
  }
  let saved = load()
  if (!app.dev) {
    moveIn()
    saved = load()
  }
  const leap = app.dev && q.has('phase')
  const game = leap ? jump(+q.get('phase')! as PhaseId, +(q.get('at') ?? 0.4)) : new Game(saved ?? fresh())
  if (leap) {
    if (saved) game.s.settings = saved.settings
    // From here on a refresh carries on, instead of starting the preview again.
    history.replaceState(null, '', '?dev')
  }
  const sound = new Sound()
  gfx.quality = game.s.settings.quality
  app.game = game
  app.sound = sound
  hear()
  app.host = new Host(game, gfx, sound)
  if (app.dev) (window as any).px = { app, game, host: app.host, redraw, jump, clear, store, sky: (id: string) => SKY[id] }
  // In free play the player is still away from their own game.
  const again = saved && !leap ? loadFree() : null
  if (again) game.roam(again, saved!.last)
  else if (saved && !leap) greet(game.away())

  follow(game, !!saved)
  direct()
  render(<Shell />, ui)
  sound.start()
  app.place = game.s.phase
  app.host.go(app.place)
  app.host.listen(view)
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    app.keyed = true
    putDown()
    if (press(e)) e.preventDefault()
  })
  // What a controller presses arrives as events too, but not trusted ones.
  addEventListener('pointerdown', (e) => e.isTrusted && putDown(), true)
  addEventListener('wheel', putDown, { capture: true, passive: true })
  // A nudge of the table is not a hand on the mouse.
  addEventListener('pointermove', (e) => e.pointerType === 'mouse' && Math.hypot(e.movementX, e.movementY) > 2 && putDown(), true)
  // A clicked button lets go of the keyboard, so that the keys keep playing.
  addEventListener('click', (e) => e.detail > 0 && (e.target as Element).closest?.('button, [role="button"]') && (document.activeElement as HTMLElement | null)?.blur())
  addEventListener('keyup', (e) => {
    letGo(e)
    app.host.key(e.code, false)
  })
  addEventListener('pointerup', letGo)
  addEventListener('pointercancel', letGo)
  addEventListener('blur', letGo)

  let lost = false
  const save = () => {
    if (!app.sealed && Date.now() > app.held && mine()) app.warn = store(game.own, game.home && game.s) ? (lost ? 'Reload to restore the picture.' : '') : 'Can’t save here. Copy your code in Settings.'
  }
  if (unread) toast('Couldn’t read your last save', 'It’s been set aside. A new game has begun.')
  app.save = save

  // Phones take the graphics away from sleeping tabs. The game goes on; the picture needs a fresh start.
  const restart = () => { save(); location.reload() }
  view.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; save(); redraw() })
  view.addEventListener('webglcontextrestored', restart)

  let last = performance.now()
  let since = 0
  let step: number | null = null
  const frame = (now: number) => {
    const dt = step ?? (now - last) / 1000
    last = now
    // A long gap means the tab or the computer slept: treat it as time away. Only the wall clock sees both.
    if (step === null && Math.abs(game.now() - game.s.last) > 30000) {
      // Free play has no time away of its own.
      if (game.home) game.s.last = game.now()
      else greet(game.away())
      redraw()
    } else game.tick(Math.min(dt, 30))
    poll(now, dt)
    runSaved(dt)
    if (!lost) app.host.frame(dt)
    since += dt
    if (since > 10) {
      since = 0
      save()
    }
  }
  openLoop((now, draws) => {
    // The game steps as it draws, so that it catches up on whatever was left out.
    if (draws && step === null) frame(now)
  }, { full: fullRate, limit: limitBehind }).wake()
  // Exact, repeatable frames for recording.
  if (app.dev) (window as any).px.step = (dt: number) => { step = dt; frame(performance.now()) }

  document.addEventListener('visibilitychange', () => document.hidden && save())
  addEventListener('pagehide', save)
  // After those two, so that an account is sent what they have saved.
  if (app.dev) return
  void startOnline()
  setInterval(watchOlder, 3000)
}

/** Previews are only for admins and for local copies. To anyone else `?dev` means nothing: https://github.com/michaeldrotar/stay-put-games#admin-pages */
async function mayPreview(): Promise<boolean> {
  if (import.meta.env.DEV || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return true
  const script = 'https://www.stayputgames.com/admin/is-admin.js'
  return import(/* @vite-ignore */ script).then((it) => it.isAdmin()).catch(() => false)
}

app.dev = q.has('dev') && (await mayPreview())
if (app.dev) {
  // Previews never count, so any number of them may run.
  useSlot('dev')
  start()
} else {
  sit('parallax', {
    play: start,
    wait: (take) => render(<Elsewhere take={take} />, document.getElementById('ui')!),
    leave: () => {
      app.save()
      app.sealed = true
      location.reload()
    },
  })
}
