import type { Mood } from 'stubworks/music'

const MAJOR = [0, 2, 4, 5, 7, 9, 11]
const LYDIAN = [0, 2, 4, 6, 7, 9, 11]
const MIXOLYDIAN = [0, 2, 4, 5, 7, 9, 10]
const DORIAN = [0, 2, 3, 5, 7, 9, 10]
const MINOR = [0, 2, 3, 5, 7, 8, 10]
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10]

/** Each phase's music. It begins with the phase's quietest way in. */
export const MOODS: Record<number, Mood> = {
  1: { root: 45, mode: MAJOR, scale: [0, 7, 12, 14, 19], bpm: 50, parts: ['rest', 'open'], turns: [[0, 0, 5, 5], [0, 3, 0, 4], [5, 3, 0, 0]] },
  2: { root: 45, mode: MAJOR, scale: [0, 2, 4, 7, 9], bpm: 84, parts: ['open', 'walk', 'song', 'bare', 'full', 'rest'], turns: [[0, 5, 3, 4], [0, 2, 3, 3], [5, 3, 0, 4], [3, 4, 2, 5], [1, 3, 0, 0], [0, 4, 5, 3]] },
  3: { root: 48, mode: MAJOR, scale: [0, 2, 4, 7, 9], bpm: 96, parts: ['walk', 'song', 'bare', 'full', 'open'], turns: [[3, 0, 4, 5], [0, 4, 1, 3], [5, 4, 3, 4], [3, 3, 0, 4], [1, 5, 3, 0], [0, 2, 5, 3]] },
  4: { root: 50, mode: MIXOLYDIAN, scale: [0, 2, 5, 7, 9], bpm: 90, parts: ['open', 'walk', 'bare', 'song', 'full'], turns: [[0, 6, 3, 0], [0, 4, 6, 3], [5, 3, 0, 6], [3, 0, 6, 6]] },
  5: { root: 43, mode: DORIAN, scale: [0, 3, 5, 7, 10], bpm: 100, parts: ['walk', 'bare', 'full', 'open', 'song'], turns: [[0, 3, 0, 6], [0, 2, 3, 6], [5, 6, 0, 0], [3, 6, 2, 0]] },
  6: { root: 41, mode: LYDIAN, scale: [0, 2, 4, 7, 11], bpm: 66, parts: ['rest', 'open', 'walk', 'song'], turns: [[0, 1, 5, 4], [0, 4, 1, 0], [5, 2, 1, 0], [2, 5, 1, 4]] },
  7: { root: 48, mode: MAJOR, scale: [0, 2, 4, 7, 9], bpm: 76, parts: ['open', 'song', 'walk', 'full', 'rest'], turns: [[0, 3, 5, 4], [3, 4, 0, 2], [5, 2, 3, 0], [1, 4, 0, 5]] },
  8: { root: 38, mode: MINOR, scale: [0, 3, 5, 7, 10], bpm: 58, parts: ['rest', 'open', 'song', 'walk'], turns: [[0, 5, 2, 6], [0, 3, 5, 4], [5, 6, 0, 0], [3, 0, 5, 6]] },
  9: { root: 45, mode: LYDIAN, scale: [0, 2, 4, 6, 9], bpm: 72, parts: ['open', 'song', 'rest', 'walk', 'full'], turns: [[0, 1, 0, 4], [5, 1, 4, 0], [2, 1, 5, 4], [0, 4, 5, 1]] },
  10: { root: 33, mode: PHRYGIAN, scale: [0, 1, 5, 7, 8], bpm: 46, parts: ['rest', 'open', 'walk'], turns: [[0, 1, 0, 6], [0, 5, 1, 0], [3, 1, 0, 0], [5, 6, 0, 1]] },
}
