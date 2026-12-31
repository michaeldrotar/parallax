import { BUTTON, buttonsOf } from 'stubworks/pad'

/**
 * What the button at the bottom or on the right does, so that no press ever does two things. In play it is the same on every
 * controller: the scene's action is at the bottom. Everywhere else it is what the controller with this `id` is used to.
 */
export const meaning = (id: string, button: number, playing: boolean) =>
  playing ? (button === BUTTON.bottom ? 'act' : 'cancel') : button === buttonsOf(id).confirm ? 'confirm' : 'back'
