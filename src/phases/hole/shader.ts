import type { Table } from '../../gfx/gfx'

const EDGE = 2.598
/** Each step of a ray, in radians round the mass, and how many it may take. */
const STEP = 0.1
const STEPS = 96
/** Rays in the table lie closest together where they only just miss: the least of these distances, and how far out and in they go. */
const FINE = 0.003
const FAR = Math.asinh(12 / FINE)
const RAYS = 1024

/**
 * The way of every ray past the mass, which depends only on how far off centre
 * it is. Across: that distance. Down: steps round the mass. Holds how close the
 * ray is there (1 / radius), by how much it is bent in the end, and whether it
 * falls in.
 */
export const RAY: Table = { w: RAYS, h: STEPS + 1, get data() { return trace() } }

/** Big, and only read once, on the way to the graphics card. So nothing keeps it here. */
function trace() {
  const data = new Float32Array(RAYS * (STEPS + 1) * 4)
  let bend = 0
  // Inwards, so that rays that fall in keep the bend of the last that did not.
  for (let x = RAYS - 1; x >= 0; x--) {
    const b = Math.max(1e-3, EDGE + FINE * Math.sinh(((x / (RAYS - 1)) * 2 - 1) * FAR))
    const way = [0]
    let u = 0
    let du = 1 / b
    let dark = 1
    while (way.length <= STEPS) {
      const from = u
      u += du * STEP * 0.5
      du += (-u + 1.5 * u * u) * STEP
      u += du * STEP * 0.5
      way.push(u)
      if (u >= 1) break
      if (u <= 0) {
        bend = (way.length - 1) * STEP - (STEP * u) / Math.min(u - from, -1e-5) - Math.PI
        dark = 0
        break
      }
    }
    for (let y = 0; y <= STEPS; y++) data.set([way[y] ?? (dark ? 2 : -1), bend, dark, 0], (y * RAYS + x) * 4)
  }
  return data
}

/** Reads the table for a ray `b` off centre, `phi` round the mass, and says where a point of the sky appears. */
const RAYS_GLSL = `
const float EDGE = ${EDGE};
vec4 ray(float b, float phi){
  float x = (b - EDGE) / ${FINE};
  x = sign(x) * log(abs(x) + sqrt(x*x + 1.)) / ${FAR.toFixed(6)};
  return look(0, vec2(((x*.5 + .5) * ${RAYS - 1}. + .5) / ${RAYS}., (phi / ${STEP} + .5) / ${STEPS + 1}.));
}
vec2 place(float b, vec2 e, float bend){
  float a = uP[1].w; vec2 s = e*(b - 15.*bend)/EDGE*uP[0].x; return vec2(cos(a)*s.x - sin(a)*s.y, sin(a)*s.x + cos(a)*s.y);
}
float bent(float b){ return b > uP[2].x*1.25 ? 2./b + 2.95/(b*b) : ray(b, 0.).y; }
/** Clouds far behind, and their colour. */
vec2 clouds(vec2 s){ return vec2(fbm(s*.42+3.) * fbm(s*.7 - 8.), fbm(s*.3)); }
vec2 seen(){
  vec2 w = world()/uP[0].x; w.y = -w.y;
  float cr = cos(uP[0].z), sr = sin(uP[0].z);
  return vec2(cr*w.x+sr*w.y, -sr*w.x+cr*w.y);
}
`
/** The clouds away from the hole, to be drawn soft. */
export const FAR_CLOUDS = RAYS_GLSL + `void main(){
  vec2 p = seen(); float l = max(length(p), 1e-4), b = l*EDGE;
  o = vec4(b > EDGE*1.6 ? clouds(place(b, p/l, bent(b))) : vec2(0.), 0., 0.);
}`

/**
 * The hole. Every pixel follows its own ray backwards past the mass, so the
 * far side of the disc rises over the top, its underside shows below, and the
 * stars behind smear into arcs. A ray that never comes out again is black.
 *
 * uP[0]: radius of the dark in world units, disc light, roll, tilt
 * uP[1]: star density, ring light, disc clock (s), sky angle
 * uP[2]: outer edge of the disc (horizon radii), flare, sky haze, jets
 * uP[3]: warmth 0 (ember) to 1 (white hot), pulse in the ring
 */
export const HOLE = RAYS_GLSL + `
float pnoise(vec2 p, float per){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  float a = mod(i.y, per), b = mod(i.y+1., per);
  return mix(mix(hash(vec2(i.x,a)), hash(vec2(i.x+1.,a)), f.x), mix(hash(vec2(i.x,b)), hash(vec2(i.x+1.,b)), f.x), f.y);
}
float streaks(float r, float th, float t){
  float w = 1.5 * pow(r, -1.5);
  float s = 0.;
  // Inner gas laps outer gas; two overlapping sheets keep it from winding up for ever.
  for (int k = 0; k < 2; k++) {
    float ph = fract(t/46. + float(k)*.5);
    float y = (th - w*(ph-.5)*46.) / 6.28318;
    float n = .55*pnoise(vec2(r*3.1 + float(k)*17., y*7.), 7.) + .3*pnoise(vec2(r*8.3 + float(k)*5., y*13.), 13.) + .15*pnoise(vec2(r*21., y*31.), 31.);
    s += n * (1. - abs(2.*ph-1.));
  }
  return s;
}
vec3 heat(float t){
  vec3 c = mix(vec3(.32,.035,.006), vec3(1.,.26,.05), smoothstep(.12,.5,t));
  c = mix(c, vec3(1.,.56,.24), smoothstep(.45,.95,t));
  return mix(c, vec3(.86,.9,1.08), smoothstep(.95,1.9,t));
}
/** Light from the disc at a point, premultiplied, with how much it hides. */
vec4 disc(float u, float phi, vec2 e, float ci, float si, bool fine){
  float r = 1./u, R0 = 2.75, R1 = uP[2].x;
  if (r < R0*.86 || r > R1) return vec4(0.);
  vec3 P = vec3(e*sin(phi), cos(phi)) * r;
  float th = atan(P.y*ci - P.z*si, P.x);
  float beta = sqrt(.5/max(r-1., 1.2));
  // One side comes towards the eye and the other goes away.
  float vz = -cos(th)*si;
  float g = sqrt(1.-beta*beta) / (1. - beta*vz) * sqrt(1.-1./r);
  float n = fine ? streaks(r, th, uP[1].z) : .5;
  float x = (r-R0)/(R1-R0);
  float body = smoothstep(R0*.86, R0*1.12, r) * pow(1.-smoothstep(.25, 1., x), 1.6);
  float lane = smoothstep(.22,.78,n);
  float temp = (.35 + .75*uP[3].x) * pow(R0/r, .72) * g * (.8+.5*n) * (1.+.35*uP[2].y);
  float I = pow(R0/r, 1.9) * pow(g, 2.6) * (.12 + 1.75*lane*lane) * body * uP[0].y;
  return vec4(heat(temp)*I*2.1, clamp(body*(.35+.75*lane)*min(1., uP[0].y*1.4), 0., .96));
}
void main(){
  vec2 p = seen();
  float b = max(length(p), 1e-4)*EDGE;
  vec2 e = p/length(p);
  float ci = cos(uP[0].w), si = sin(uP[0].w);
  vec3 col = vec3(0.); float tr = 1.;
  float bend = bent(b); bool dark = false;
  if (b <= uP[2].x*1.25) {
    dark = ray(b, 0.).z > .5;
    // Each time the ray passes through the plane of the disc.
    float cross_ = atan(ci, -si*e.y); if (cross_ < 0.) cross_ += 3.14159265;
    for (int hit = 0; hit < 3; hit++) {
      float u = ray(b, cross_).x;
      if (u > .02 && u < 1. && tr > .02) {
        vec4 d = disc(u, cross_, e, ci, si, hit < 2);
        col += tr*d.rgb; tr *= 1.-d.a;
      }
      cross_ += 3.14159265;
    }
  }
  // The ring: light that went round before it reached us.
  float off = b - EDGE;
  float near_ = 1. - .6*e.x;
  float ring = exp(-abs(off-.05)*17.) * step(-.05, off) + .16*exp(-max(off,0.)*2.4)*step(0., off);
  vec3 rc = mix(vec3(1.,.5,.2), vec3(1.,.86,.72), .35+.5*uP[3].x);
  col += rc * ring * uP[1].y * near_ * (1.+uP[3].y*1.6) * mix(.45, 1., tr);
  if (!dark && b > EDGE) {
    // Where this ray came from, as a place in the sky behind.
    float shrink = 1. / (1. + 15.*(2./(b*b) + 9./(b*b*b)) * step(b, 30.) * smoothstep(EDGE*1.9, EDGE, b)*2.);
    vec2 s = place(b, e, bend);
    vec2 px = s*uCam.z;
    float st = dust(px/27., .15*uP[1].x) + .7*dust(px/14.+40., .10*uP[1].x) + 1.5*dust(px/61.+9., .10*uP[1].x);
    // Close to the hole the clouds are drawn too small to be soft.
    float near_soft = smoothstep(EDGE*1.7, EDGE*1.9, b);
    vec2 haze = near_soft < 1. ? mix(clouds(s), soft(1).xy, near_soft) : soft(1).xy;
    float tint = hash(floor(px/27.)+5.);
    col += tr * mix(vec3(.6,.76,1.), vec3(1.,.82,.62), tint*tint) * st * .8 * shrink;
    col += tr * mix(vec3(.05,.09,.26), vec3(.26,.09,.13), haze.y) * pow(haze.x*2.6, 2.2) * uP[2].z * shrink;
  }
  // The camera's bloom would fog the dark, so take away as much as it adds.
  if (dark) col -= tr * vec3(.017,.0105,.0075) * min(1.6, uP[0].y + 7.5*max(0., uP[1].y - 1.45));
  // Jets, along the axis of the disc.
  float ax = abs(p.x), ay = abs(p.y);
  float jet = uP[2].w * exp(-ax*ax/(.0025+.0032*ay*ay)) * exp(-ay*.6) * smoothstep(.98, 1.5, length(p)) * (.75+.5*noise(vec2(p.x*3., ay*2.4 - uP[1].z*1.6)));
  col += vec3(.45,.62,1.) * jet * mix(.35,1.,tr);
  o = vec4(col, 1.);
}`
