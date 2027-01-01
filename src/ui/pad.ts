import { BUTTON, buttonsOf, openPads, type Pad, type Way } from 'stubworks/pad'
import type { PhaseId } from '../core/types'
import { app, hear, redraw } from './app'
import { toast } from './director'
import { meaning } from './face'
import { awake, back, go, last, nearest, openSettings, pageKey, place, reach, start, step, turn } from './keys'
import { fromStudio } from './out'
import { hold, letGo } from './saved'
import { skyKey, skyMap } from './skyview'

const pads = openPads({ trigger: 0.5, standard: true })
const ARROWS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }
const LETTERS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' }
const TO: Record<Way, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const key = (code: string, repeat = false) => new KeyboardEvent('keydown', { code, repeat })

/** The arrow keys that stand for a stick or d-pad. A paddle only goes to and fro, so there the two ways never mix. */
function arrows(x: number, y: number, phase: PhaseId): string[] {
  const far = Math.hypot(x, y)
  if (far < 0.4) return []
  const one = phase < 4
  const wide = one ? Math.abs(x) > Math.abs(y) : Math.abs(x) > far * 0.38
  const high = one ? !wide : Math.abs(y) > far * 0.38
  return [...(wide ? [x < 0 ? ARROWS.left : ARROWS.right] : []), ...(high ? [y < 0 ? ARROWS.up : ARROWS.down] : [])]
}

/** The keys that are held down for the scene. What it doesn't take yet is offered again. */
class Held {
  private keys = new Set<string>()
  constructor(private send: (code: string, down: boolean) => boolean) {}
  set(want: string[]) {
    // First whatever is let go, because two keys can mean the same.
    for (const code of this.keys) if (!want.includes(code)) {
      this.keys.delete(code)
      this.send(code, false)
    }
    for (const code of want) if (!this.keys.has(code) && this.send(code, true)) this.keys.add(code)
  }
}
const scene = new Held((code, down) => app.host.key(code, down))

/** Buttons on the screen that are in no panel, list or dialog. The first of them is where to begin. */
const REST = ['.menu > footer > .wrap button', '.sky-hint button', '.icon:has(em)', '.corner button', '.return', '.panel > header .big', '.dock button', '.mute', '.sky-zoom button', '.sky-top button']
/** The focus is among those. */
let among = false
const rest = () => REST.flatMap((where) => [...document.querySelectorAll<HTMLButtonElement>(where)]).filter((e, i, all) => !e.disabled && e.getClientRects().length && all.indexOf(e) === i)

/** What the controller is at, which is marked on the screen. */
let at: Element | null = null
function mark(el: Element | null) {
  if (el === at) return
  at?.removeAttribute('data-at')
  if (!el && at === document.activeElement) (at as HTMLElement).blur()
  el?.setAttribute('data-at', '')
  at = el
}
/** Where that was, in case it goes away, and in what. */
let box: DOMRect | null = null
let around: Element | null = null
let kept = 0

/** Make sure that something has the focus wherever there is something to choose. */
function keep(now: number) {
  kept = now
  const root = among ? null : place()
  // A ring marks its own place.
  if (!among && (!root || (app.pageKeys && root.matches('.panel')))) return mark(null)
  const body = root && (root.querySelector('.body') ?? root)
  const others = body ? [] : rest()
  let el: Element | null = last && last.getClientRects().length && (body ? body.contains(last) : others.includes(last as HTMLButtonElement)) ? last : null
  if (!el) {
    const all = body ? reach(body) : others
    // What has just gone can be bought again soon, or something else has come in its place.
    el = body && body !== around ? first(root, body, all) : box ? closest(all, box) : (all[0] ?? null)
    if (el) (el as HTMLElement).focus({ preventScroll: true })
  }
  around = body
  box = el?.getBoundingClientRect() ?? null
  mark(el)
}
/** Where to begin: at the answer to a card, or else at the top, unless there is something to read before. */
function first(root: Element, body: Element, all: HTMLElement[]) {
  const answer = root.querySelector(':scope > .btn.main:last-child, :scope > .body > .btn.main:last-child')
  if (answer) return answer
  const el = start(all)
  return el && el.getBoundingClientRect().top < body.getBoundingClientRect().bottom ? el : null
}
function closest(all: HTMLElement[], { left, right, top, bottom }: DOMRect) {
  const far = (e: Element) => {
    const b = e.getBoundingClientRect()
    return Math.hypot(Math.max(b.left - right, left - b.right, 0), Math.max(b.top - bottom, top - b.bottom, 0))
  }
  return all.length ? all.reduce((a, b) => (far(b) < far(a) ? b : a)) : null
}

/** Go that way in a panel or dialog. Sideways, a slider or a list of options changes instead. */
function steer(root: Element, way: Way, repeats: boolean) {
  const by = TO[way][0]
  if (by && at instanceof HTMLInputElement && at.type === 'range') {
    // One step at a time, and much faster when held.
    const n = repeats ? Math.max(1, Math.round((+at.max - +at.min) / +at.step / 25)) : 1
    by < 0 ? at.stepDown(n) : at.stepUp(n)
    at.dispatchEvent(new Event('input', { bubbles: true }))
  } else if (by && at instanceof HTMLSelectElement) option(at, by)
  else step(root, TO[way])
}
function option(el: HTMLSelectElement, by: number) {
  el.selectedIndex = (el.selectedIndex + by + el.length) % el.length
  el.dispatchEvent(new Event('change', { bubbles: true }))
}

/** What is being pressed, for the buttons that go on for as long as they are held. */
let down: Element | null = null
function press(el: Element | null) {
  if (!el || (el as HTMLButtonElement).disabled) return
  if (el instanceof HTMLTextAreaElement) return void type(el)
  if (el instanceof HTMLSelectElement) return option(el, 1)
  down = el
  el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
}
function lift() {
  if (down) (down.isConnected ? down : window).dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
  down = null
}

/** The shared keyboard has the controller: https://github.com/michaeldrotar/stay-put-games#type-with-a-controller */
let typing = false
async function type(field: HTMLTextAreaElement) {
  typing = true
  release()
  const url = 'https://www.stayputgames.com/keyboard/keyboard.js'
  await fromStudio(url).then((it) => {
    app.keyless = false
    return it.openKeyboard(field)
  }, () => void (app.keyless = true)).catch(() => {})
  typing = false
  redraw()
}

/** Which buttons were pressed for the scene. A press that closes something isn't meant for the scene as well. */
let acts = { bottom: false, trigger: false }
/** When the star map takes the button that is held on it again. */
let again = Infinity
/** What was open in the last frame. */
let was = ''

/** Let go of everything. */
function release() {
  scene.set([])
  lift()
  acts = { bottom: false, trigger: false }
  again = Infinity
  letGo(new KeyboardEvent('keyup', { code: 'pad' }))
}
/** The player uses something else now. */
export function putDown() {
  if (app.pad === null) return
  release()
  mark(null)
  among = false
  app.pad = null
  redraw()
}

/** A stick at rest is never quite in the middle. */
const lean = (v = 0) => Math.sign(v) * Math.max(0, (Math.abs(v) - 0.2) / 0.8) ** 1.5

/** Read the controller. Call it every frame. It works through what the keys do. */
export function poll(now: number, dt: number) {
  if (typing) return
  const pad = pads.read(now)
  if (!pad) {
    if (app.pad === null) return
    putDown()
    // The game can't stop, so there is nothing to open.
    return toast('Controller disconnected', 'Your game goes on.')
  }
  if (!document.hasFocus()) return app.pad === null ? undefined : release()
  const { id } = pad.gamepad
  const fresh = app.pad === null
  if (pad.acts && app.pad !== id) {
    app.pad = id
    redraw()
  }
  if (app.pad === null) return
  if (pad.acts && app.sound.blocked) hear()
  work(now, dt, pad, fresh)
}

function work(now: number, dt: number, pad: Pad, fresh: boolean) {
  const { confirm } = buttonsOf(pad.gamepad.id)
  const root = place()
  const dialog = !!root?.matches('.modal')
  const sky = app.sky && !dialog
  // Something has opened or closed: whatever is held was meant for what was there before.
  const is = `${dialog} ${!!app.ask} ${app.view} ${sky} ${!!root}`
  if (is !== was) {
    if (was) pads.settle()
    was = is
    among = false
    again = Infinity
    kept = 0
  }
  if (app.hush) return release()

  const { down: held, pressed, moved } = pad
  const cross = [12, 13, 14, 15].some((b) => held[b])
  const free = !dialog && !sky
  const face = [BUTTON.bottom, BUTTON.right].find((b) => pressed[b])
  const does = face === undefined ? null : meaning(pad.gamepad.id, face, free && !root && !among)
  // Browsers show a controller at its first press, and the first after something else only shows where the focus is.
  const quiet = pad.first || (fresh && !!(root || sky))
  if (!quiet) {
    if (pressed[BUTTON.bottom]) acts.bottom = does === 'act'
    if (pressed[BUTTON.rightTrigger]) acts.trigger = free
  }
  acts.bottom &&= held[BUTTON.bottom]
  acts.trigger &&= held[BUTTON.rightTrigger]
  const [x, y] = cross ? (root || among ? [0, 0] : [+held[15] - +held[14], +held[13] - +held[12]]) : [pad.x, pad.y]
  scene.set(free ? [...arrows(x, y, app.place), ...(acts.bottom || acts.trigger ? ['Space'] : [])] : [])

  if (down && !held[confirm]) lift()
  if (!held[BUTTON.leftTrigger]) letGo(new KeyboardEvent('keyup', { code: 'pad' }))
  if (!quiet) {
    // The buttons after these are the d-pad's, which `moved` tells about.
    if (Object.values(BUTTON).some((b) => pressed[b])) push(now, pad, { root, sky, dialog }, does)
    else if (moved && among && (cross || !free)) nearest(rest(), at, TO[moved])?.focus()
    else if (moved && !among && root && (dialog || cross)) app.pageKeys && !dialog ? pageKey(key(ARROWS[moved])) : steer(root, moved, pad.repeats)
    else if (moved && !among && sky) skyKey(key((cross ? ARROWS : LETTERS)[moved]))
    if (sky && held[confirm] && now >= again) {
      again = now + 110
      skyKey(key('Enter', true))
    }
  }

  const tilt = lean(pad.gamepad.axes[3])
  if (tilt && sky) skyMap().nearer(Math.exp(-2.5 * tilt * dt))
  else if (tilt) root?.querySelector('.body')?.scrollBy({ top: tilt * dt * 1300 })
  if (pad.acts || moved || now - kept > 100) keep(now)
}

function push(now: number, { pressed }: Pad, { root, sky, dialog }: { root: Element | null; sky: boolean; dialog: boolean }, does: ReturnType<typeof meaning> | null) {
  const { menu, view, left, top, leftShoulder, rightShoulder, leftTrigger } = BUTTON
  const ring = !dialog && root && app.pageKeys ? pageKey : null
  if (pressed[menu]) {
    if (dialog) back()
    else if (awake()) openSettings()
  } else if (does === 'cancel') app.host.key('Escape', true)
  else if (does === 'back') {
    if (among) among = false
    else back()
  } else if (pressed[view]) {
    among = !among && !dialog && rest().length > 0
    if (among) {
      const to = rest()[0]
      // Help rather than whatever happens to come first, unless something is new.
      ;(to.matches('.icon:not(:has(em))') ? document.querySelector<HTMLElement>('.icon[data-first]') ?? to : to).focus()
    }
  } else if (pressed[left]) {
    if (!ring?.(key('KeyX'))) go('KeyR')
  } else if (pressed[top]) go('KeyE')
  else if (pressed[leftShoulder] || pressed[rightShoulder]) {
    among = false
    const tabs = dialog ? root : document.querySelector(sky ? '.menu' : '.panel')
    if (tabs) turn(tabs, pressed[leftShoulder] ? -1 : 1)
  } else if (pressed[leftTrigger] && !app.ask) {
    app.away = null
    hold('pad')
  } else if (does === 'confirm') {
    if (among) {
      const el = at
      // More than one press is likely there.
      among = !!el?.matches('.sky-zoom *')
      press(el)
    } else if (sky) {
      again = now + 400
      skyKey(key('Enter'))
    } else if (ring) ring(key('Enter'))
    else if (root) press(at)
  }
}
