import {
  Activity, AlarmClock, Anchor, Anvil, Aperture, ArrowBigUp, ArrowDownToLine, Asterisk, Atom, AudioWaveform, BatteryCharging, BatteryFull, Bird, Blend, Blocks,
  Boxes, Cable, ChartNoAxesColumnIncreasing, ChevronsDown, ChevronsRight, CircleDot, CirclePlay, CirclePlus, Clock, CloudFog, Coffee, Combine, Compass,
  Component, Crosshair, Crown, Diamond, Disc3, Dog, Donut, Droplets, Dumbbell, Expand, Factory, Fan, FastForward, Feather, Fish, Flame, FlameKindling,
  FlipHorizontal2, FlipVertical2, Flower, Flower2, Focus, Footprints, Gamepad2, Gauge, Gem, Glasses, Hand, HandHeart, Handshake, Heart, HeartPulse, Hexagon,
  History, Hourglass, House, Infinity as Endless, Landmark, Layers, Leaf, Lightbulb, Link, Magnet, MapPin, Maximize, Merge, MoonStar, Mountain, MoveVertical,
  Music, Navigation, Network, Orbit, Package, Pickaxe, Plane, Puzzle, Rabbit, Sunset, Radiation, Radio, Repeat, Rocket, Sailboat, Volleyball, Scaling, Send,
  Shapes, Shell, Shield, ShieldCheck, ShieldHalf, Ship, Shrink, SkipForward, Snail, Snowflake, Sparkles, Spline, Split, Sprout, Star, Sun, Sunrise, Target,
  Telescope, Timer, TimerReset, Tornado, TrendingUp, Triangle, Trophy, Turtle, Users, Watch, Waves, Waypoints, Weight, Wind, Zap,
  type IconNode,
} from 'lucide'
import type { RGB } from '../gfx/gfx'

/** The same kind of help has the same colour wherever it turns up. */
const HUE = {
  /** Strength, heat. */
  ember: [1, 0.46, 0.28],
  /** Playing by hand, light, riches. */
  gold: [1, 0.79, 0.32],
  /** Growth. */
  lime: [0.7, 0.95, 0.36],
  /** Room, more of something. */
  mint: [0.3, 0.95, 0.68],
  /** Speed. */
  cyan: [0.26, 0.84, 1],
  /** Patience, cold. */
  azure: [0.4, 0.58, 1],
  /** Pairs and pulls. */
  violet: [0.66, 0.48, 1],
  /** Variety, wonders. */
  magenta: [0.98, 0.44, 0.88],
  rose: [1, 0.46, 0.58],
  /** Whatever strengthens the other powers. */
  ice: [0.84, 0.93, 1],
} satisfies Record<string, RGB>

export interface Emblem { icon: IconNode; color: RGB }
const e = (icon: IconNode, hue: keyof typeof HUE): Emblem => ({ icon, color: HUE[hue] as RGB })

/** The sign and the colour of every option of every power, in order. No sign is used twice, so that a sky tells what was chosen. */
export const EMBLEMS: Record<string, Emblem[]> = {
  Lyr: [e(Zap, 'ember'), e(Wind, 'cyan')],
  Cas: [e(Trophy, 'gold'), e(Sparkles, 'magenta')],
  UMi: [e(Crosshair, 'ember'), e(MoveVertical, 'mint')],
  Del: [e(Footprints, 'cyan'), e(Anchor, 'azure')],

  Gem: [e(Users, 'mint'), e(Handshake, 'gold')],
  Cyg: [e(Feather, 'magenta'), e(Flower, 'lime')],
  CrB: [e(Crown, 'gold'), e(Shield, 'azure')],
  Aql: [e(Flame, 'ember'), e(Magnet, 'violet')],

  Boo: [e(ChevronsRight, 'cyan'), e(BatteryCharging, 'ember')],
  Dra: [e(Shapes, 'magenta'), e(CirclePlus, 'mint')],
  Aur: [e(Music, 'violet'), e(AudioWaveform, 'gold')],
  Sge: [e(Target, 'gold'), e(Layers, 'ice')],

  Peg: [e(Rocket, 'cyan'), e(Split, 'magenta')],
  Cep: [e(FlipHorizontal2, 'violet'), e(House, 'mint')],
  Crt: [e(ShieldCheck, 'azure'), e(BatteryFull, 'lime')],
  Ara: [e(Pickaxe, 'gold'), e(Radio, 'violet')],
  Sct: [e(ShieldHalf, 'gold'), e(Gem, 'ice')],

  Eri: [e(Waves, 'cyan'), e(Dog, 'lime')],
  Tau: [e(Shrink, 'ember'), e(Hourglass, 'azure')],
  Leo: [e(Mountain, 'ember'), e(Weight, 'violet')],
  Lep: [e(Rabbit, 'gold'), e(Boxes, 'ice')],

  Sgr: [e(Sun, 'gold'), e(Focus, 'magenta'), e(Orbit, 'mint')],
  Vir: [e(Factory, 'ember'), e(Hexagon, 'lime'), e(Diamond, 'ice')],
  Lib: [e(Snowflake, 'azure'), e(Donut, 'gold'), e(Link, 'violet')],
  CrA: [e(Hand, 'gold'), e(Telescope, 'lime'), e(ChartNoAxesColumnIncreasing, 'ice')],
  Tri: [e(Triangle, 'violet'), e(Maximize, 'mint')],

  Sco: [e(CircleDot, 'rose'), e(Gauge, 'mint'), e(ArrowDownToLine, 'ember')],
  Hya: [e(Sprout, 'lime'), e(TimerReset, 'azure'), e(Anvil, 'gold')],
  CMa: [e(Sunrise, 'gold'), e(CloudFog, 'violet'), e(Leaf, 'mint')],
  Phe: [e(Bird, 'gold'), e(FlameKindling, 'ember')],
  CMi: [e(Sunset, 'gold'), e(Endless, 'ice')],

  Pav: [e(Send, 'cyan'), e(Flower2, 'magenta')],
  Vel: [e(Sailboat, 'cyan'), e(Compass, 'azure'), e(Puzzle, 'lime')],
  Col: [e(Navigation, 'gold'), e(Blend, 'ice')],

  Oph: [e(Clock, 'violet'), e(AlarmClock, 'gold'), e(ChevronsDown, 'azure')],
  Ser: [e(Cable, 'mint'), e(Radiation, 'ember'), e(Disc3, 'gold')],
  Crv: [e(Lightbulb, 'gold'), e(Aperture, 'cyan'), e(Combine, 'ice')],
  Cru: [e(MapPin, 'rose'), e(Star, 'gold'), e(Dumbbell, 'violet')],

  UMa: [e(FastForward, 'cyan'), e(Package, 'gold')],
  Ori: [e(MoonStar, 'violet'), e(FlipVertical2, 'ice')],
  Cet: [e(Droplets, 'azure'), e(Shell, 'gold')],
  Aqr: [e(ArrowBigUp, 'magenta'), e(Network, 'gold')],
  Hor: [e(Watch, 'violet'), e(Timer, 'cyan')],
  And: [e(Heart, 'rose'), e(HandHeart, 'gold')],
  Psc: [e(Fish, 'cyan'), e(Waypoints, 'lime')],
  Car: [e(Ship, 'gold'), e(Tornado, 'cyan')],

  'set.2': [e(Repeat, 'azure'), e(CirclePlay, 'ember'), e(Landmark, 'ice')],
  'set.3': [e(Glasses, 'violet'), e(TrendingUp, 'lime'), e(Volleyball, 'magenta')],
  'set.4': [e(Activity, 'cyan'), e(Turtle, 'azure'), e(Expand, 'mint')],
  'set.5': [e(Atom, 'gold'), e(Component, 'magenta'), e(Fan, 'cyan')],
  'set.6': [e(Scaling, 'mint'), e(Merge, 'violet'), e(History, 'azure')],
  'set.7': [e(Gamepad2, 'gold'), e(Plane, 'cyan'), e(Coffee, 'azure')],
  'set.8': [e(HeartPulse, 'rose'), e(Blocks, 'mint'), e(Asterisk, 'ice')],
  'set.9': [e(Spline, 'violet'), e(Snail, 'azure'), e(SkipForward, 'cyan')],
}
