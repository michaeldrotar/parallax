import { BUTTON } from 'stubworks/pad'
import { expect, it } from 'vitest'
import { meaning } from '../src/ui/face'

const { bottom, right } = BUTTON
const XBOX = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)'
const SONY = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'
const NINTENDO = 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)'
const both = (id: string, playing: boolean) => [bottom, right].map((button) => meaning(id, button, playing))

it.each([XBOX, SONY, NINTENDO])('acts with the button at the bottom while playing, on %s', (id) => expect(both(id, true)).toEqual(['act', 'cancel']))

it.each([
  [XBOX, ['confirm', 'back']],
  [SONY, ['confirm', 'back']],
  [NINTENDO, ['back', 'confirm']],
])('confirms and goes back in menus as players of %s are used to', (id, want) => expect(both(id, false)).toEqual(want))
