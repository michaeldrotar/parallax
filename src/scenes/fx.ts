import { clamp, mix, type RGB } from 'stubworks/glow'

export { clamp, ease, mix, near, Particles, scale, TAU, Trail } from 'stubworks/glow'

/** Colour of a star from its B−V index, the way the eye would exaggerate it. */
export function starColor(bv: number): RGB {
  const k = clamp((bv + 0.3) / 2)
  return k < 0.35 ? mix([0.55, 0.7, 1], [1, 0.98, 0.95], k / 0.35) : mix([1, 0.98, 0.95], [1, 0.5, 0.22], (k - 0.35) / 0.65)
}

/** Clouds for `SPACE`, to be drawn soft. */
export const CLOUDS = `void main(){
  vec2 q = vec2(uv.x * uRes.x, (1.-uv.y) * uRes.y) / 520.;
  float n = fbm(q*1.3 + uT*.004) ; float m = fbm(q*2.1 - uT*.003 + n*1.5);
  o = vec4(pow(n*m, 1.6));
}`

/** Soft starfield used behind most scenes, over soft `CLOUDS`. uP[0]: rgb tint, amount. uP[1].x: star density. */
export const SPACE = `void main(){
  vec2 p = vec2(uv.x * uRes.x, (1.-uv.y) * uRes.y);
  float s = dust(p/26., .10*uP[1].x) + .8*dust(p/15. + 40., .06*uP[1].x);
  o = vec4(uP[0].rgb * soft(0).x * uP[0].a + vec3(.75,.85,1.) * s * .55, 1.);
}`
