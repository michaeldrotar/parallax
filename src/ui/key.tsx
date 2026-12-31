import { lookOf, PART } from 'stubworks/look'
import { BUTTON, buttonsOf } from 'stubworks/pad'
import { app } from './app'

const PARTS = { ...BUTTON, ...PART }
/** A part of the controller, by where it is, or by what it does in a menu. */
export type Part = keyof typeof PARTS | 'confirm' | 'back'

/** What a part looks like on the controller in use, or on the one with this `id`. */
export function Sign({ of, id = app.pad ?? '' }: { of: Part; id?: string }) {
  const n = of === 'confirm' || of === 'back' ? buttonsOf(id)[of] : PARTS[of]
  return <span class="sign" dangerouslySetInnerHTML={{ __html: lookOf(id)[n].picture }} />
}

/** What to press: a key, or parts of the controller while that is what the player uses. */
export const Key = ({ k, pad = [] }: { k?: string; pad?: Part | Part[] }) =>
  app.pad === null ? (k ? <kbd>{k}</kbd> : null) : <>{[pad].flat().map((p) => <Sign key={p} of={p} />)}</>

/** A text in which `{leftStick}` and the like stand for parts of the controller. */
export const Words = ({ text }: { text: string }) => <>{text.split(/\{(\w+)\}/).map((t, i) => (i % 2 ? <Sign of={t as Part} /> : t))}</>
