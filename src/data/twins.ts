/**
 * Stars that look like one from Earth and are really two. The second comes into
 * view when the map is close, only to be looked at: it plays no part in the game.
 *
 * Keyed by star, as in `Lyr.2`. Places are measured from that star, in units of
 * the map, and are wider than the real gaps so that they can be seen.
 */
export interface Twin {
  x: number
  y: number
  mag: number
  bv: number
  name: string
  text: string
  /** Far behind its star: how much of the map's movement it misses. */
  lag?: number
  /** Each of the two is a pair as well: which way the star's own lies, then the second's. */
  pairs?: [{ x: number; y: number }, { x: number; y: number }]
  /** The star swells and fades, once in this many seconds. */
  pulse?: number
}

export const TWINS: Record<string, Twin> = {
  // Delta Lyrae
  'Lyr.2': {
    x: 0.38, y: -0.22, mag: 5.6, bv: -0.2, lag: 0.45,
    name: 'A star far behind',
    text: 'It only looks close. It’s hundreds of light-years farther away, and the two happen to line up from Earth. Move the map and the gap changes, because near things shift more than far ones. That’s parallax, much exaggerated here.',
  },
  // Epsilon Lyrae
  'Lyr.5': {
    x: 0.13, y: -0.42, mag: 4.7, bv: 0.16, pairs: [{ x: 0.16, y: 0.045 }, { x: -0.04, y: 0.17 }],
    name: 'Its other half',
    text: 'These two are held together by gravity. One trip around each other takes hundreds of thousands of years. Zoom in further and each is a pair too, so astronomers call them the Double Double.',
  },
  // Delta Cephei
  'Cep.3': {
    x: -0.1, y: 0.42, mag: 6.2, bv: -0.12, pulse: 5.4,
    name: 'Its companion',
    text: 'Astronomers think these two travel together. The brighter one swells and fades every 5.4 days, or seconds here. Stars like it showed us how far away other galaxies are.',
  },
}
