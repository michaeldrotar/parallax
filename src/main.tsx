import './moved'
import '@fontsource-variable/outfit'
import '@fontsource-variable/fraunces'
import { render } from 'preact'
import { Sound } from './audio/sound'
import { Game, SKY } from './core/game'
import { jump } from './core/jump'
import { report } from './core/report'
import { clear, fresh, load, loadFree, store, unread, useSlot } from './core/save'
import type { PhaseId } from './core/types'
import { Gfx } from './gfx/gfx'
import { Host } from './scenes/host'
import { app, hear, redraw } from './ui/app'
import { follow } from './ui/counts'
import { direct, greet, toast } from './ui/director'
import { Elsewhere } from './ui/elsewhere'
import { press } from './ui/keys'
import { letGo, runSaved } from './ui/saved'
import { mine, sit } from './ui/seat'
import { Shell } from './ui/shell'
import './ui/style.css'

const q = new URLSearchParams(location.search)

function start() {
  const ui = document.getElementById('ui')!
  let gfx: Gfx
  try {
    gfx = new Gfx(document.getElementById('view') as HTMLCanvasElement, document.getElementById('over') as HTMLCanvasElement)
  } catch {
    report('game_error', { error: 'No graphics' })
    ui.innerHTML = '<p style="position:fixed;inset:0;display:grid;place-items:center;text-align:center;padding:2rem">Parallax couldn’t start. Check that WebGL 2 is enabled or try another browser.</p>'
    return
  }
  const saved = load()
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
  // Many browsers let a page that has been played before make sound at once. The rest wait for a gesture, and any will do.
  sound.unlock()
  for (const type of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(type, () => sound.unlock(), true)
  app.place = game.s.phase
  app.host.go(app.place)
  app.host.listen(document.getElementById('view')!)
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    app.keyed = true
    if (press(e)) e.preventDefault()
  })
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
    if (!app.sealed && mine()) app.warn = store(game.own, game.home && game.s) ? (lost ? 'Reload to restore the picture.' : '') : 'Can’t save here. Copy your code in Settings.'
  }
  if (unread) toast('Couldn’t read your last save', 'It’s been set aside. A new game has begun.')
  ;(app as any).save = save

  // Phones take the graphics away from sleeping tabs. The game goes on; the picture needs a fresh start.
  const view = document.getElementById('view')!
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
    runSaved(dt)
    if (!lost) app.host.frame(dt)
    since += dt
    if (since > 10) {
      since = 0
      save()
    }
  }
  const loop = (now: number) => {
    requestAnimationFrame(loop)
    if (step === null) frame(now)
  }
  requestAnimationFrame(loop)
  // Exact, repeatable frames for recording.
  if (app.dev) (window as any).px.step = (dt: number) => { step = dt; frame(performance.now()) }

  document.addEventListener('visibilitychange', () => {
    sound.suspend(document.hidden || !document.hasFocus())
    if (document.hidden) save()
  })
  // Another window or app in front: the game may still be in sight, but it should not be heard.
  addEventListener('blur', () => sound.suspend(true))
  addEventListener('focus', () => sound.suspend(document.hidden))
  addEventListener('pagehide', save)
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
      ;(app as any).save?.()
      app.sealed = true
      location.reload()
    },
  })
}
