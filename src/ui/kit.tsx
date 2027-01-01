import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { mult } from '../core/format'
import type { RGB } from '../gfx/gfx'
import { rgbCss } from '../gfx/gfx'
import { app, show } from './app'
import * as I from './icons'
import { Key, Sign } from './key'

/** The way out of a panel or dialog. Keys have their own, so they skip it. */
export const Close = () => (
  <button type="button" class="btn quiet close" aria-label="Close" data-skip onClick={() => show(null)}><I.Close /><Key k="Esc" pad="back" /></button>
)

export interface Tab<T extends string> {
  id: T
  name: string
  /** How many new things are in it. `true`: there is something to do. */
  badge?: number | boolean
}
/** Tabs across the top. The Tab key goes through them, whatever is selected below. */
export function Tabs<T extends string>({ tabs, at, go, label }: { tabs: Tab<T>[]; at: T; go: (id: T) => void; label: string }) {
  return (
    <div class="tabs" role="tablist" aria-label={label}>
      {tabs.map(({ id, name, badge }) => (
        <button key={id} type="button" role="tab" class="tab" data-skip aria-selected={at === id} aria-label={badge ? `${name}, ${badge === true ? 'something to do' : `${badge} new`}` : undefined} onClick={() => go(id)}>
          {name}{badge === true ? <i class="dot" /> : badge ? <em>{badge}</em> : null}
        </button>
      ))}
      <Key k="Tab" pad={['leftShoulder', 'rightShoulder']} />
    </div>
  )
}

/** A dialog over the scene, with a title or tabs that stay in place. */
export function Dialog({ title, tabs, wide, children }: { title?: string; tabs?: ComponentChildren; wide?: boolean; children: ComponentChildren }) {
  return (
    <div class="veil" onClick={() => show(null)}>
      <div class={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header>{title ? <h2>{title}</h2> : tabs}<Close /></header>
        <div class="body">{children}</div>
      </div>
    </div>
  )
}

/** A question or a message over everything. Clicking beside it closes it, if it may be left. */
export function Modal({ title, close, children }: { title: string; close?: () => void; children: ComponentChildren }) {
  return (
    <div class="veil" onClick={close}>
      <div class="modal" role="dialog" aria-label={title} onClick={close && ((e) => e.stopPropagation())}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  )
}

/** Press and hold to repeat, for anything a player will want many of. */
export function Button({ onClick, disabled, children, title, kind = '', repeat, label, on }: {
  onClick: () => void
  disabled?: boolean
  children: ComponentChildren
  title?: string
  kind?: '' | 'main' | 'quiet' | 'warn'
  repeat?: boolean
  label?: string
  /** For a button that switches something on and off. */
  on?: boolean
}) {
  const timer = useRef(0)
  const fn = useRef(onClick)
  fn.current = onClick
  const stop = () => clearTimeout(timer.current)
  useEffect(() => stop, [])
  useEffect(() => { if (disabled) stop() }, [disabled])
  const start = () => {
    if (!repeat) return
    let wait = 380
    const again = () => {
      fn.current()
      wait = Math.max(45, wait * 0.8)
      timer.current = window.setTimeout(again, wait)
    }
    timer.current = window.setTimeout(again, wait)
  }
  return (
    <button type="button" class={`btn ${kind}`} disabled={disabled} title={title} aria-label={label} aria-pressed={on} onClick={onClick} onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}>
      {children}
    </button>
  )
}

export function Bar({ value, tint, label }: { value: number; tint?: RGB; label?: string }) {
  return (
    <div class="bar" role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${Math.min(1, Math.max(0, value)) * 100}%`, background: tint ? rgbCss(tint) : undefined }} />
    </div>
  )
}

/** A named number in a row. */
export function Stat({ label, value, hint }: { label: string; value: ComponentChildren; hint?: string }) {
  return (
    <div class="stat" title={hint}>
      <span>{label}</span>
      <b>{value}</b>
    </div>
  )
}

export function Slider({ value, min = 0, max = 1, step = 0.01, onInput, label }: { value: number; min?: number; max?: number; step?: number; onInput: (v: number) => void; label: string }) {
  return <input type="range" class="slider" aria-label={label} value={value} min={min} max={max} step={step} onInput={(e) => onInput(+(e.target as HTMLInputElement).value)} />
}

export function Section({ title, aside, children }: { title: string; aside?: ComponentChildren; children: ComponentChildren }) {
  return (
    <section class="sec">
      <header>
        <h3>{title}</h3>
        {aside && <span class="aside">{aside}</span>}
      </header>
      {children}
    </section>
  )
}

/** Which keys work a ring, for as long as there are keys. */
export const RingKeys = ({ of }: { of: string }) =>
  app.pad === null
    ? <p class="keys"><kbd>←</kbd><kbd>→</kbd> {of} <kbd>↑</kbd><kbd>↓</kbd><kbd>Enter</kbd> choose</p>
    : <p class="keys"><Sign of="dpad" /> {of} and choices <Sign of="confirm" /> choose</p>

/** Better or worse. `edge` is the smallest change that counts as either. */
export const tone = (k: number, edge = 0.004) => (k > 1 + edge ? 'good' : k < 1 - edge ? 'bad' : '')

/** The kinds that fit the open place of a ring: what each does, and what it would change there. */
export function Kinds<K extends string>({ have, now, marked, put, of, change, edge }: {
  have: K[]
  now: K
  marked: K
  put: (k: K) => void
  of: (k: K) => { name: string; text: string; sign: ComponentChildren; color: RGB }
  change: (k: K) => number
  edge?: number
}) {
  return (
    <div class="ring-pick">
      {have.map((k, i) => {
        const { name, text, sign, color } = of(k)
        const by = k === now ? 1 : change(k)
        return (
          <button key={k} type="button" class={`btn ${k === now ? 'main' : ''} ${marked === k ? 'ring-mark' : ''}`} aria-pressed={k === now} style={{ '--c': rgbCss(color) }} onClick={() => put(k)}>
            <svg viewBox="-14 -14 28 28" aria-hidden="true">{sign}</svg>
            <span class="grow"><b>{name} <kbd>{i + 1}</kbd></b><small>{text}</small></span>
            {k !== now && <em class={tone(by, edge) || 'note'}>{mult(by)}</em>}
          </button>
        )
      })}
    </div>
  )
}
