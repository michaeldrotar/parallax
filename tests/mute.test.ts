import { expect, it } from 'vitest'
import { fresh } from '../src/core/save'
import { loud, muteAll, muteOne } from '../src/audio/mute'

const settings = (sound: boolean, music: boolean) => {
  const t = fresh().settings
  if (!sound) muteOne(t, 'sound')
  if (!music) muteOne(t, 'music')
  return t
}
const heard = (t: ReturnType<typeof settings>) => [loud(t, 'sound') > 0, loud(t, 'music') > 0]

it('mutes everything, and brings back only what could be heard before', () => {
  for (const was of [[true, true], [true, false], [false, true]] as [boolean, boolean][]) {
    const t = settings(...was)
    muteAll(t)
    expect(heard(t)).toEqual([false, false])
    muteAll(t)
    expect(heard(t)).toEqual(was)
  }
  // With both off there is nothing to bring back but everything.
  const t = settings(false, false)
  muteAll(t)
  expect(heard(t)).toEqual([true, true])
})

it('brings back a single channel out of a complete mute', () => {
  const t = settings(true, true)
  muteAll(t)
  muteOne(t, 'music')
  expect(heard(t)).toEqual([false, true])
})
