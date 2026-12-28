import type { Save } from '../core/save'

type Settings = Save['settings']
export type Channel = 'sound' | 'music'

const USUAL = { sound: 0.7, music: 0.5 }
/** How loud a channel is right now. */
export const loud = (t: Settings, k: Channel) => (t.mute || t[`${k}Off`] ? 0 : t[k])

function open(t: Settings, k: Channel) {
  t[`${k}Off`] = false
  t[k] ||= USUAL[k]
}

/** Silence everything, or bring back whatever could be heard before. */
export function muteAll(t: Settings) {
  if (t.mute) t.mute = false
  else if (loud(t, 'sound') || loud(t, 'music')) t.mute = true
  else for (const k of ['sound', 'music'] as const) open(t, k)
}

/** Silence one channel, or let it be heard again. */
export function muteOne(t: Settings, k: Channel) {
  if (loud(t, k)) t[`${k}Off`] = true
  else {
    // Out of a complete silence, only this one comes back.
    if (t.mute) t.soundOff = t.musicOff = true
    t.mute = false
    open(t, k)
  }
}

/** Setting how loud a channel is also lets it be heard. */
export function setLevel(t: Settings, k: Channel, v: number) {
  if (v > 0 && !loud(t, k)) muteOne(t, k)
  t[k] = v
}
