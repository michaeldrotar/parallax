import { sharedKey } from 'stubworks/keys'
import { muteAll } from '../audio/mute'
import { PANELS } from '../phases'
import { app, hear, redraw, show, toggleSky } from './app'
import { goHome } from './director'
import { hasSaved, hold } from './saved'
import { skyKey } from './skyview'

export const awake = () => app.game.free || app.game.s.phase > 1 || (app.game.s.count.hits ?? 0) >= 2

/** Silence everything, or bring it back. */
export function toggleMute() {
  muteAll(app.game.own.settings)
  hear()
  redraw()
}

/** One key for every place in the interface. The help lists them, with the ones that every game shares. */
export const HOTKEYS: { code: string; key: string; name: string; on: () => boolean; go: () => void }[] = [
  { code: 'KeyE', key: 'E', name: 'Star map', on: () => app.game.conOpen('Lyr') || app.game.s.phase > 1, go: toggleSky },
  { code: 'KeyR', key: 'R', name: 'Panel', on: () => !!PANELS[app.game.s.phase], go: () => { show('panel'); begin() } },
  { code: 'KeyT', key: 'T', name: 'Hold to speed up time', on: hasSaved, go: () => { app.away = null; hold('KeyT') } },
  { code: 'KeyB', key: 'B', name: 'Back to your game', on: () => !!app.game.home, go: goHome },
  { code: 'KeyN', key: 'N', name: 'Dream', on: () => app.game.s.cycle > 1, go: () => show('dream') },
  { code: 'KeyJ', key: 'J', name: 'Journal', on: awake, go: () => { show('journal'); begin() } },
  { code: 'KeyH', key: 'H', name: 'Help', on: awake, go: () => show('guide') },
]

/** Go to the place that a key stands for, if it is there now. */
export function go(code: string) {
  const hot = HOTKEYS.find((h) => h.code === code)
  if (!app.away && !app.ask && hot?.on()) hot.go()
}

/** Every control that keys can reach. Tabs and the way out have keys of their own. */
const CONTROLS = ':is(button:not(:disabled), a[href], input, select, textarea, [tabindex="0"]):not([data-skip])'
export const reach = (root: Element) => [...root.querySelectorAll<HTMLElement>(CONTROLS)].filter((e) => e.getClientRects().length)

/** What keys move around in: a dialog, or else the open panel. */
export const place = () => document.querySelector('.modal') ?? (app.sky ? null : document.querySelector('.panel'))
/** Where the player was, so that the keys go on from there after a click. */
export let last: Element | null = null
addEventListener('focusin', (e) => (last = e.target as Element))

/** Where to begin among these: at what is in use, or what is marked as first, or else at the top. */
export const start = (all: HTMLElement[]) => all.find((e) => e.matches('[aria-pressed="true"], [data-first], [data-first] *')) ?? all[0]
/** Give a key to the page that has keys of its own. Returns true if it was used. */
export const pageKey = (e: KeyboardEvent) => !!app.pageKeys?.(e) && !!++app.game.s.moves

/** Start at the top of whatever has just been opened. */
function begin() {
  // Once it has been drawn.
  setTimeout(() => {
    const root = place()?.querySelector('.body')
    if (app.pageKeys || !root) return
    start(reach(root))?.focus()
    root.scrollTop = 0
  }, 40)
}

const WAY: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }

/** To the next tab, going round at the ends unless told not to. */
export function turn(root: ParentNode, by: number, round = true) {
  const tabs = [...root.querySelectorAll<HTMLElement>('[role="tab"]')]
  const at = tabs.findIndex((e) => e.ariaSelected === 'true')
  const to = tabs[round ? (at + by + tabs.length) % tabs.length : at + by]
  if (!to || tabs.length < 2) return
  to.click()
  if (!app.sky || app.view) begin()
}

/** Move to the nearest control that way. Sideways, where there is none, to the next tab. */
export function step(root: Element, [dx, dy]: [number, number]) {
  const body = root.querySelector('.body') ?? root
  const all = reach(body)
  // Also from a button that has just run out of something to spend.
  const from = all.find((e) => e === document.activeElement) ?? (last && body.contains(last) && last.getClientRects().length ? last : null)
  if (dx && !from) return turn(root, dx, false)
  if (!from) return all.length && all[0].getBoundingClientRect().top < body.getBoundingClientRect().bottom ? all[0].focus() : body.scrollBy({ top: dy * 160 })
  const best = nearest(all, from, [dx, dy])
  if (!best && dx) return from.closest('[role="group"]') ? undefined : turn(root, dx, false)
  // Read on past whatever has nothing to press, instead of jumping over it.
  const view = body.getBoundingClientRect()
  const to = best?.getBoundingClientRect()
  if (!best || !to || to.top > view.bottom + 60 || to.bottom < view.top - 60) return body.scrollBy({ top: dy * 160 })
  best.focus()
  best.scrollIntoView({ block: 'nearest' })
}

/** The nearest of these that way. */
export function nearest(all: HTMLElement[], from: Element | null, [dx, dy]: [number, number]): HTMLElement | null {
  if (!from) return all[0] ?? null
  const a = from.getBoundingClientRect()
  let best: HTMLElement | null = null
  let low = Infinity
  for (const e of all) {
    if (e === from) continue
    const b = e.getBoundingClientRect()
    const x = (b.left + b.right - a.left - a.right) / 2
    const y = (b.top + b.bottom - a.top - a.bottom) / 2
    const along = x * dx + y * dy
    // Controls that overlap across the way count as straight ahead.
    const gap = dx ? Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom) : Math.max(a.left, b.left) - Math.min(a.right, b.right)
    const off = Math.abs(dx ? y : x)
    const aside = gap > 0 ? gap + off * 0.3 : off * 0.05
    if (along < 4 || (dx && aside > along)) continue
    const cost = along + aside * 2.5
    if (cost < low) {
      low = cost
      best = e
    }
  }
  return best
}

/** Close whatever is open, or step back in it. Returns false if there is nothing to close. */
export function back(): boolean {
  if (app.ask) return app.ask.later(), true
  if (app.away) return (app.away = null), redraw(), true
  if (app.view && app.view !== 'panel') return show(null), true
  if (app.sky) return skyKey(new KeyboardEvent('keydown', { code: 'Escape' })) || (toggleSky(), true)
  if (app.view) return show(null), true
  return false
}
export function openSettings() {
  show('settings')
  begin()
}

/** Returns true if the key was used. */
export function press(e: KeyboardEvent): boolean {
  const key = sharedKey(e)
  if (key === 'mute') return toggleMute(), true
  const el = e.target as HTMLElement
  const typing = el instanceof HTMLTextAreaElement
  const modal = document.querySelector('.modal')
  const focused = el !== document.body && el.matches?.(':focus-visible')
  if (key === 'menu') {
    if (typing) return el.blur(), true
    if (back()) return true
    if (focused) return el.blur(), true
    if (app.host.key(e.code, true)) return true
    // With nothing to close, it opens the settings.
    if (app.hush || !awake()) return false
    openSettings()
    return true
  }
  // Held down, it must not go on to open what it has just closed.
  if (e.code === 'Escape') return true
  // Tab goes from tab to tab, the way shoulder buttons would, and does nothing where there are none.
  if (e.code === 'Tab') {
    if (typing) el.blur()
    const root = modal ?? document.querySelector(app.sky ? '.menu' : '.panel')
    if (root) turn(root, e.shiftKey ? -1 : 1)
    return true
  }
  if (typing) return false
  const hot = HOTKEYS.find((h) => h.code === e.code)
  if (hot && !app.hush && !app.ask && hot.on() && (!app.away || hot.key === 'T')) {
    if (!e.repeat) hot.go()
    return true
  }
  if (app.hush) return false
  const way = WAY[e.code]
  const root = place()
  if (root) {
    const native = el instanceof HTMLSelectElement || (way?.[0] && el instanceof HTMLInputElement && el.type === 'range')
    if (native && way) return false
    if (!modal && pageKey(e)) return true
    if (way) return step(root, way), true
    if (e.code === 'Enter' && modal && !focused) return modal.querySelector<HTMLElement>('.btn.main')?.click(), true
    if (e.code === 'Enter' && !focused && last && reach(root).includes(last as HTMLElement)) return (last as HTMLElement).focus(), true
    if (e.code === 'Enter' && el instanceof HTMLInputElement && el.type === 'checkbox') return el.click(), true
    if (modal) return false
    // The scene goes on beside an open panel. Letters still steer it, and Space is still its button.
    return e.code !== 'Enter' && app.host.key(e.code, true)
  }
  // A focused button takes its own Enter and Space.
  if (focused && (e.code === 'Enter' || e.code === 'Space')) return false
  if (app.sky) return skyKey(e)
  return app.host.key(e.code, true)
}
