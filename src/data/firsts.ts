import type { Game } from '../core/game'
import type { PhaseId } from '../core/types'

/** Small milestones, called achievements in the game. Each adds 2% to all energy, for good. */
export interface First {
  id: string
  name: string
  text: string
  /** The phase it belongs to, or a part of the list of its own. */
  group: PhaseId | 'sky' | 'time' | 'lives'
  goal: number
  have: (g: Game) => number
  /** Earned by playing: a count that lasts through every life, and that free play adds to. */
  key?: string
}
/** What each is worth. */
export const FIRST = 0.02

const f = (group: First['group'], id: string, name: string, text: string, have: First['have'], goal = 1): First => ({ id, name, text, group, goal, have })
/** Reaching a phase. */
const reach = (p: PhaseId, name: string, text: string) => f(p, `p${p}`, name, text, (g) => +(g.s.phase >= p || g.s.cycle > 1))
/** Playing a phase well. */
const hand = (p: PhaseId, id: string, name: string, text: string, key: string, goal: number): First => ({ ...f(p, id, name, text, (g) => g.own.tally[key] ?? 0, goal), key })
const mastered = (g: Game, level: number) => Object.keys(g.s.mastery).filter((k) => g.mastery(+k as PhaseId) >= level).length
const best = (g: Game) => Math.max(0, ...Object.keys(g.s.mastery).map((k) => g.mastery(+k as PhaseId)))
const days = (g: Game) => (g.now() - g.s.created) / 864e5

export const FIRSTS: First[] = [
  hand(1, 'touch', 'Something touched you', 'Return the ball for the first time', 'hits', 1),

  { ...reach(2, 'Someone over there', 'See the far side of the court'), id: 'see' },
  hand(2, 'r10', 'Back and forth', 'Reach 10 hits in a rally', 'bestRally', 10),
  hand(2, 'won10', 'Good game', 'Win 10 points', 'won', 10),
  hand(2, 'still25', 'Quiet hands', 'Return 25 balls while standing still', 'still', 25),
  hand(2, 'motes50', 'Magpie', 'Strike 50 motes', 'motes', 50),
  hand(2, 'hits100', 'Practice', 'Return the ball 100 times', 'hits', 100),

  reach(3, 'Partners', 'Stop counting points'),
  hand(3, 'r25', 'In step', 'Reach 25 hits in a rally', 'bestRally', 25),
  hand(3, 'r50', 'A long conversation', 'Reach 50 hits in a rally', 'bestRally', 50),
  hand(3, 'r100', 'A hundred replies', 'Reach 100 hits in a rally', 'bestRally', 100),
  hand(3, 'r250', 'Lost count', 'Reach 250 hits in a rally', 'bestRally', 250),

  reach(4, 'Hands off', 'Let the paddle play'),
  hand(4, 'sparks', 'Spark catcher', 'Catch 1,000 sparks', 'feat.sparks', 1000),
  hand(4, 'sparkRow', 'On a thread', 'Catch 100 sparks in a row', 'feat.sparkRow', 100),

  reach(5, 'More of us', 'Close the ring'),
  hand(5, 'catches', 'Safe hands', 'Catch 250 balls with your shield', 'feat.catches', 250),
  hand(5, 'catchRow', 'Nothing gets out', 'Catch 60 balls without a miss', 'feat.catchRow', 60),

  reach(6, 'Heavy', 'Let them touch'),
  hand(6, 'merges', 'Stick together', 'Merge orbs 400 times', 'feat.merges', 400),
  hand(6, 'mergeRow', 'Landslide', 'Set off a chain of 8 merges', 'feat.mergeRow', 8),

  reach(7, 'First light', 'Watch the core become a star'),
  hand(7, 'boards', 'Gardener', 'Light every flower on 15 boards', 'feat.boards', 15),
  hand(7, 'boardRow', 'Green fingers', 'Light 12 boards without skipping', 'feat.boardRow', 12),

  reach(8, 'Autumn', 'Reach the red giant'),
  hand(8, 'embers', 'Warm hands', 'Touch 750 embers', 'feat.embers', 750),
  hand(8, 'breaths', 'Deep breaths', 'Take 20 whole breaths in a row', 'feat.breaths', 20),

  reach(9, 'All at once', 'See the supernova'),
  hand(9, 'births', 'Nursery', 'Form 100 stars', 'feat.births', 100),
  hand(9, 'cluster', 'Close company', 'Form a cluster of 6 stars', 'feat.cluster', 6),

  reach(10, 'What is left', 'Find the black hole'),
  hand(10, 'lights', 'Lamplighter', 'Gather 200 lights', 'feat.lights', 200),
  hand(10, 'throwLights', 'One good throw', 'Gather 10 lights with one throw', 'feat.throwLights', 10),
  f(10, 'swallow', 'Goodbye', 'Give a constellation to the dark', (g) => (g.s.cycle > 1 ? 1 : g.s.swallowed.length)),
  f(10, 'fall', 'Again', 'Fall into the dark', (g) => g.s.cycle - 1),

  f('sky', 'star', 'A light goes on', 'Light a star', (g) => g.starCount),
  f('sky', 's25', 'A few lights', 'Light 25 stars', (g) => g.starCount, 25),
  f('sky', 's75', 'A spill of milk', 'Light 75 stars', (g) => g.starCount, 75),
  f('sky', 's150', 'A river of light', 'Light 150 stars', (g) => g.starCount, 150),
  f('sky', 's250', 'More than you can see', 'Light 250 stars', (g) => g.starCount, 250),
  f('sky', 's362', 'The whole sky', 'Light 362 stars in one life', (g) => g.starCount, 362),
  f('sky', 'figure', 'It was a shape all along', 'Finish a constellation', (g) => (g.s.cycle > 1 ? 1 : g.finished.length)),
  f('sky', 'c5', 'Stories', 'Finish 5 constellations', (g) => g.finished.length, 5),
  f('sky', 'c12', 'Zodiac', 'Finish 12 constellations', (g) => g.finished.length, 12),
  f('sky', 'c24', 'Navigator', 'Finish 24 constellations', (g) => g.finished.length, 24),
  f('sky', 'c36', 'Cartographer', 'Finish 36 constellations', (g) => g.finished.length, 36),

  f('time', 'play1', 'An hour well spent', 'Play well for an hour', (g) => (g.s.count.played ?? 0) / 3600),
  f('time', 'play10', 'Ten hours', 'Play well for 10 hours', (g) => (g.s.count.played ?? 0) / 3600, 10),
  f('time', 'play50', 'Devotion', 'Play well for 50 hours', (g) => (g.s.count.played ?? 0) / 3600, 50),
  f('time', 'm5', 'Practised', 'Reach mastery 5 in one phase', best, 5),
  f('time', 'm12', 'Fluent', 'Reach mastery 12 in one phase', best, 12),
  f('time', 'mall', 'Well travelled', 'Reach mastery 3 in seven phases', (g) => mastered(g, 3), 7),
  f('time', 'd7', 'A week', 'Seven days since you woke', days, 7),
  f('time', 'd30', 'A month', 'Thirty days since you woke', days, 30),
  f('time', 'd100', 'A hundred days', 'A hundred days since you woke', days, 100),
  f('time', 'd365', 'Once around', '365 days since you woke', days, 365),

  f('lives', 'dark1', 'Remember', 'Light a dark star', (g) => g.s.dark.length),
  f('lives', 'dark4', 'Lucid', 'Light four dark stars', (g) => g.s.dark.length, 4),
  f('lives', 'dark8', 'Awake', 'Light all eight dark stars', (g) => g.s.dark.length, 8),
  f('lives', 'cross', 'The other side', 'Cross the court', (g) => +(g.s.crossed || g.s.shadow > 0)),
  f('lives', 'reflect10', 'Hall of mirrors', 'Reflect ten stars', (g) => g.s.reflected.length, 10),
  f('lives', 'web', 'Cat’s cradle', 'Hang ten filaments at once', (g) => g.s.filaments.length, 10),
  f('lives', 'life3', 'Third time', 'Begin a third life', (g) => g.s.cycle, 3),
  f('lives', 'life5', 'Old soul', 'Begin a fifth life', (g) => g.s.cycle, 5),
]
