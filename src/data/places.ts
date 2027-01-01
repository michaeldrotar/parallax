import type { PhaseId } from '../core/types'

/** Where the picture of a place is. The copy for playing offline has each of them, but no clips. */
export const pictureOf = ({ art }: { art: string }) => `media/${art}.jpg`

/** What each phase was, for someone thinking of going back. `art` names its picture and clip. */
export const PLACES: Record<PhaseId, { art: string; text: string }> = {
  1: { art: 'dark', text: 'A ball drifts out of nowhere. Move so that it finds you.' },
  2: { art: 'court', text: 'Someone is over there. Win points against them, and strike the motes.' },
  3: { art: 'rally', text: 'You’re partners now. See how long the two of you can keep it going.' },
  4: { art: 'loop', text: 'The rally plays a ring of beats. Hold to pull the balls through sparks.' },
  5: { art: 'reactor', text: 'A ring of paddles holds the swarm in. Catch whatever slips through.' },
  6: { art: 'gathering', text: 'Drop matter into orbit. Two of a size become something bigger.' },
  7: { art: 'sphere', text: 'Turn the mirrors until light reaches every flower.' },
  8: { art: 'giant', text: 'Breathe with the old red star, and touch the embers with its rim.' },
  9: { art: 'nova', text: 'Sweep the gas together until it is thick enough to shine.' },
  10: { art: 'hole', text: 'Throw light around what is left, and gather more on the way.' },
}
