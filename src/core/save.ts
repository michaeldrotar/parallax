import { apart } from './apart'
import type { PhaseId } from './types'

export interface Save {
  v: 1
  /** Which price list the energy was earned under. */
  era: number
  created: number
  /** Wall-clock time of the last tick, for time away. */
  last: number
  energy: number
  /** Energy gathered this life, and in all lives. */
  total: number
  allTime: number
  /** Game seconds lived this life and in this phase. */
  tau: number
  phaseTau: number
  phase: PhaseId
  cycle: number
  /** Star id → rank. Gates are stored as `gate.N`. */
  stars: Record<string, number>
  /** Powers: which option is chosen. */
  choice: Record<string, number>
  /** Private state of each phase's engine. */
  local: Partial<Record<PhaseId, any>>
  /** Rate carried over from the phases before. */
  legacy: number
  /** Recent hand-made energy per second, before automation. */
  avg: number
  log: string[]
  firsts: string[]
  mastery: Partial<Record<PhaseId, number>>
  /** Seconds away that are still to be spent. */
  saved: number
  count: Record<string, number>
  /** What the player has done by hand, in every life and in free play. */
  tally: Record<string, number>
  /** How often the player has changed what they built or spent saved time, so that an account can tell that they did. */
  moves: number
  // Black hole
  swallowed: string[]
  mass: number
  // Second life
  echoes: number
  echoTotal: number
  dark: string[]
  shadow: number
  crossed: boolean
  reflected: string[]
  tideHold: { level: number; until: number; ready: number }
  ascendant: string[]
  companion: PhaseId | 0
  bond: Partial<Record<PhaseId, number>>
  filaments: [string, string][]
  keep: string[]
  /** `keys`: the paddle does not follow the mouse. */
  settings: { sound: number; music: number; sci: boolean; calm: boolean; quality: number; keys: boolean; soundOff: boolean; musicOff: boolean; mute: boolean }
}

export const fresh = (now = Date.now()): Save => ({
  v: 1, era: 3, created: now, last: now, energy: 0, total: 0, allTime: 0, tau: 0, phaseTau: 0, phase: 1, cycle: 1,
  stars: {}, choice: {}, local: {}, legacy: 0, avg: 0, log: [], firsts: [], mastery: {},
  saved: 0, count: {}, tally: {}, moves: 0,
  swallowed: [], mass: 1,
  echoes: 0, echoTotal: 0, dark: [], shadow: 0, crossed: false, reflected: [], tideHold: { level: 0, until: 0, ready: 0 },
  ascendant: [], companion: 0, bond: {}, filaments: [], keep: [],
  settings: { sound: 0.7, music: 0.5, sci: false, calm: false, quality: 1, keys: false, soundOff: false, musicOff: false, mute: false },
})

/** Counts that last. */
const TALLIED = /^(hits|still|motes|won|bestRally|feat\..+)$/
export const tallied = (key: string) => TALLIED.test(key)

/** Set when the last save could not be read and was put aside. */
export let unread = false

const KEY = 'parallax.save'
let slot = KEY
/** Keep previews away from the real save. */
export const useSlot = (name: string) => void (slot = `${KEY}.${name}`)

/** Keep the player's save, and the free play they are in the middle of. */
export function store(s: Save, free: Save | null = null) {
  try {
    localStorage.setItem(slot, JSON.stringify(s))
    if (free) localStorage.setItem(`${slot}.free`, JSON.stringify(free))
    else localStorage.removeItem(`${slot}.free`)
    return true
  } catch {
    return false
  }
}

export function load(): Save | null {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(slot)
    return raw ? revive(raw) : null
  } catch {
    // Never let a new game overwrite a save that could not be read.
    try {
      unread = !!raw
      if (raw) {
        localStorage.setItem(`${slot}.unread`, raw)
        localStorage.removeItem(slot)
        apart(localStorage)
      }
    } catch {}
    return null
  }
}

export function loadFree(): Save | null {
  try {
    return revive(localStorage.getItem(`${slot}.free`)!)
  } catch {
    return null
  }
}

export function clear() {
  try {
    localStorage.removeItem(slot)
    localStorage.removeItem(`${slot}.free`)
  } catch {}
}

/** For accounts: an older game leaves alone what a newer one has saved. Goes up when it couldn't play that right. */
export const VERSION = 1

/** A first life that has yet to leave the dark is not a game that anybody would miss. */
export const begun = ({ phase, cycle }: Save) => phase > 1 || cycle > 1

/** The save as an account keeps it: null for none, or for a life that has yet to leave the dark, and undefined if it can't be read. */
export function kept(): string | null | undefined {
  try {
    const raw = localStorage.getItem(slot)
    if (!raw) return null
    return begun(revive(raw)) ? raw : null
  } catch {
    return undefined
  }
}

/**
 * What the player has done, without what time alone brings. Time passes the same for a save on every device,
 * so two that differ only in that are the same game.
 */
export function deeds(json: string): string {
  const { era, last, energy, total, allTime, tau, phaseTau, local, legacy, avg, log, firsts, saved, count, bond, shadow, tideHold, settings, ...rest } = revive(json)
  return JSON.stringify({ ...rest, tide: tideHold.level })
}

/** How far the player is, as a number that never goes down: the stars of this life, after all lives before it. */
export function reach(json: string): number {
  const { cycle, stars } = revive(json)
  return cycle * 10000 + Object.values(stars).reduce((n, rank) => n + rank, 0)
}

export function revive(json: string): Save {
  const s = JSON.parse(json)
  if (s?.v !== 1 || typeof s.energy !== 'number' || !s.stars) throw new Error('Not a Parallax Ascension save')
  const base = fresh()
  const { hours, ...rest } = s
  // Older saves counted some time away in hours, and have only the counts of the present life.
  const tally = Object.fromEntries(Object.entries(s.count ?? {}).filter(([k]) => tallied(k)))
  return { ...base, tally, ...(hours ? { saved: hours * 3600 } : {}), ...rest, era: s.era ?? 1, settings: { ...base.settings, ...s.settings } }
}

const HEAD = 'PARALLAX1.'
export const encode = (s: Save) => HEAD + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(s))))
export function decode(code: string): Save {
  const t = code.trim()
  if (!t.startsWith(HEAD)) throw new Error('Not a Parallax Ascension save')
  return revive(new TextDecoder().decode(Uint8Array.from(atob(t.slice(HEAD.length)), (c) => c.charCodeAt(0))))
}
