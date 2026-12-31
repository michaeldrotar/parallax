import type { ComponentChildren } from 'preact'
import { GUIDE } from '../data/guide'
import { PHASES } from '../scenes/scene'
import { app, show } from './app'
import { THIRD } from '../data/constellations'
import * as I from './icons'
import { newPlaces } from './journal'
import { Key, Words, type Part } from './key'
import { HOTKEYS } from './keys'
import { Button, Dialog } from './kit'
import { hasSaved } from './saved'
import { openPowers } from './skyview'

const MOTES = [
  { flag: 'motes', name: 'Quicken', color: '#4dffbf', text: (p: number) => `Faster. Next 4 hits ×${(1 + 0.3 * p).toFixed(1)}`, d: 'M-6 -5L-1 0L-6 5M1 -5L6 0L1 5' },
  { flag: 'split', name: 'Split', color: '#b373ff', text: () => 'An extra ball for a while', d: 'M-5 0h.01M5 0h.01' },
  { flag: 'charge', name: 'Charge', color: '#ff9e26', text: (p: number) => `Next 6 hits ×${(1 + 1.5 * p).toFixed(1)}`, d: 'M0 -6L6 0L0 6L-6 0Z' },
  { flag: 'lantern', name: 'Lantern', color: '#ffe699', text: (p: number) => `Slower. Next 4 hits ×${(1 + p).toFixed(1)}`, d: 'M-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0' },
  { flag: 'prism', name: 'Prism', color: '#ff73e6', text: (p: number) => `Next 4 hits ×${(1 + 2 * p).toFixed(1)}`, d: 'M0 -6L6 5H-6Z' },
] as const

const Row = ({ icon, title, text }: { icon: ComponentChildren; title: string; text: string }) => (
  <div class="guide-row"><span class="guide-icon">{icon}</span><div><h3>{title}</h3><p>{text}</p></div></div>
)

/** What the controller does here. */
function Controller({ text, panel, sky }: { text: string; panel?: string; sky: boolean }) {
  const all: [Part | Part[], string | false | undefined][] = [
    ['confirm', 'Choose'], ['back', 'Back'], ['left', panel], ['top', sky && 'Star map'], ['menu', 'Settings'],
    ['view', 'Other buttons on the screen'], [['leftShoulder', 'rightShoulder'], (panel || sky) && 'Tabs'],
    ['leftTrigger', hasSaved() && 'Hold to speed up time'], ['rightStick', sky ? 'Scroll, or zoom the star map' : 'Scroll'],
  ]
  return (
    <div class="guide-keys">
      <p><Words text={text} /></p>
      <div class="wrap">{all.map(([part, name]) => name && <span key={name}><Key pad={part} /> {name}</span>)}</div>
      {panel && <p class="note"><Words text="While a panel is open, {dpad} moves inside it. Play on with {leftStick} and {rightTrigger}." /></p>}
      {sky && <p class="note"><Words text="In the star map, {dpad} goes through the list and {leftStick} moves across the stars." /></p>}
    </div>
  )
}

/** What this phase asks of the player, on one card. */
export function Guide() {
  const g = app.game
  // Read once is enough, however it was opened.
  g.s.count[`guide${app.place}`] = 1
  const at = GUIDE[app.place]
  // The phase just left has turned into a power.
  const past = !g.free && app.place === g.s.phase && g.unseen().find((x) => x.id === `set.${g.s.phase - 1}`)
  const found = app.place === 2 || app.place === 3 ? MOTES.filter((m) => g.has(m.flag)) : []
  return (
    <Dialog wide title={PHASES[app.place].name}>
        <Row icon={<I.Hand />} title="Play" text={at.play} />
        {g.free ? (
          <Row icon={<I.Star />} title="Star map" text="Everything here is unlocked. Switch stars and powers on and off to see what they do." />
        ) : (
          <>
            <Row icon={PHASES[app.place].panelName ? <I.Ring /> : <I.Star />} title={PHASES[app.place].panelName ?? 'Star map'} text={at.build} />
            <Row icon={<I.Flag />} title="Goal" text={at.aim} />
          </>
        )}
        {past && (
          <Row
            icon={<I.Figure />}
            title={`New power · ${PHASES[(g.s.phase - 1) as 2].name}`}
            text={`The constellations you finished there now share one constellation power. It lasts for the rest of this life.${g.s.phase === THIRD && g.s.cycle === 1 ? ' Each constellation power also has a third choice now.' : ''}`}
          />
        )}
        {newPlaces() && <Row icon={<I.Book />} title="New · Free play" text="Open the journal to play earlier phases with everything unlocked, and to earn the achievements you missed. Your own game waits for you." />}
        {found.length > 0 && (
          <div class="guide-motes">
            <p>Aim the ball at motes:</p>
            {found.map((m) => (
              <div key={m.name}>
                <svg viewBox="-13 -13 26 26" width="34" height="34" fill="none" stroke={m.color} stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle r="11.5" stroke-width="1.3" /><path d={m.d} stroke-width={m.flag === 'split' ? 6 : 2} /></svg>
                <span><b>{m.name}</b><small>{m.text(g.stat('motePow'))}</small></span>
              </div>
            ))}
          </div>
        )}
        {app.pad !== null ? <Controller text={at.pad} panel={PHASES[g.s.phase].panelName} sky={HOTKEYS[0].on()} /> : <div class="guide-keys">
          <p>{at.keys}</p>
          <div class="wrap">{HOTKEYS.filter((h) => h.on()).map((h) => <span key={h.key}><kbd>{h.key}</kbd> {h.code === 'KeyR' ? PHASES[g.s.phase].panelName : h.name}</span>)}<span><kbd>M</kbd> Mute</span><span><kbd>Esc</kbd> Back or Settings</span></div>
          <p class="note">Wherever there are tabs, <kbd>Tab</kbd> goes to the next one and <kbd>Shift</kbd> <kbd>Tab</kbd> goes back. The arrow keys and <kbd>Enter</kbd> work inside them. While a panel is open, play with WASD and <kbd>Space</kbd>. In the star map, WASD moves across the stars.</p>
        </div>}
        {past && <Button onClick={openPowers}><I.Figure /> Choose the power</Button>}
        <Button kind="main" onClick={() => show(null)}>Got it</Button>
    </Dialog>
  )
}
