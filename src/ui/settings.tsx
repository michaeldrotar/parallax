import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { fullRate, limitBehind, soundBehind } from '../core/device'
import { apart } from '../core/apart'
import { clear, decode, encode, store } from '../core/save'
import { loud, muteOne, setLevel, type Channel } from '../audio/mute'
import { app, hear, redraw } from './app'
import * as I from './icons'
import { Key } from './key'
import { toggleMute } from './keys'
import { Button, Dialog, Slider } from './kit'
import { Others } from './older'
import { hasAccount, Online, online } from './online'
import { out } from './out'

export function Settings() {
  const s = app.game.own
  const set = s.settings
  const [code, setCode] = useState('')
  const [note, setNote] = useState('')
  const [sure, setSure] = useState(false)
  const [cut, setCut] = useState(false)
  const change = () => {
    hear()
    app.host.gfx.quality = set.quality
    redraw()
  }
  const check = (on: boolean, flip: () => void, label: string, hint: string) => (
    <label class="toggle"><span><b>{label}</b><small>{hint}</small></span><input type="checkbox" checked={on} onChange={() => { flip(); change() }} /></label>
  )
  const toggle = (k: 'calm' | 'sci', label: string, hint: string) => check(set[k], () => { set[k] = !set[k] }, label, hint)
  const channel = (k: Channel, name: string, On: () => ComponentChildren, Off: () => ComponentChildren) => {
    const on = loud(set, k) > 0
    return (
      <div class="volume" data-first={k === 'sound' || undefined}>
        <Button kind="quiet" on={on} label={`${name}, on or off`} title={`${on ? 'Mute' : 'Unmute'} ${name.toLowerCase()}`} onClick={() => { muteOne(set, k); change() }}>{on ? <On /> : <Off />}</Button>
        <Slider label={`${name}, how loud`} value={on ? set[k] : 0} onInput={(v) => { setLevel(set, k, v); change() }} />
      </div>
    )
  }
  const load = () => {
    try {
      const next = decode(code)
      app.sealed = true
      if (store(next)) apart(localStorage)
      location.reload()
    } catch {
      setNote('That code didn’t work. Copy the entire code, starting with “PARALLAX1.”')
    }
  }
  return (
    <Dialog title="Settings">
        <Online />
        {channel('sound', 'Sounds', I.Sound, I.Mute)}
        {channel('music', 'Music', I.Music, I.NoMusic)}
        <Button on={set.mute} onClick={toggleMute}>{set.mute ? 'Unmute' : 'Mute everything'} <Key k="M" /></Button>
        {check(soundBehind(), () => soundBehind(!soundBehind()), 'Play sound in background', 'Keeps the sound on while you use another window.')}
        {check(!set.keys, () => { set.keys = !set.keys }, 'Paddle follows the mouse', 'Only matters early in the game, before your paddle plays by itself.')}
        {toggle('calm', 'Less motion', 'Less shaking and softer flashes')}
        {toggle('sci', 'Scientific notation', '1.23e9 instead of 1.23B')}
        <label class="field">Picture
          <select value={String(set.quality)} onChange={(e) => { set.quality = +(e.target as HTMLSelectElement).value; change() }}>
            <option value="1">Sharp</option><option value="0.7">Balanced</option><option value="0.45">Fast</option>
          </select>
        </label>
        {check(fullRate(), () => fullRate(!fullRate()), 'Full frame rate', 'Smoother on screens faster than 60 Hz. Uses more battery.')}
        {check(limitBehind(), () => limitBehind(!limitBehind()), 'Limit frame rate in background', 'Draws 30 frames a second while you use another window. Saves battery.')}
        <div class="sec">
          <h3>Your save</h3>
          <p class="note">Copy your code to make a backup{online.signedIn ? '' : ' or move to another device'}.</p>
          <div class="wrap">
            <Button onClick={async () => { const c = encode(s); try { await navigator.clipboard.writeText(c); setNote('Save code copied.') } catch { setCode(c); setNote('Copy the code below.') } }}>Copy my code</Button>
          </div>
          <textarea rows={2} aria-label="Save code" placeholder="Paste a save code here" value={code} onInput={(e) => setCode((e.target as HTMLTextAreaElement).value)} />
          {app.keyless && <p class="note" role="status">The keyboard for controllers can’t be reached. Try again once you’re back online, or paste the code with another keyboard.</p>}
          {code && <Button onClick={load}>Replace my save with this code</Button>}
          {note && <p class="note" role="status">{note}</p>}
          <Others />
          {!sure ? <Button kind="quiet" onClick={() => setSure(true)}>Start over</Button> : (
            <div class="card">
              <p>{hasAccount() ? 'You’ll erase every life and echo, on all your devices. Your account page keeps a copy of what it last received.' : 'You’ll erase every life and echo saved here. You can’t undo this.'}</p>
              <div class="wrap">
                <Button kind="warn" onClick={() => { app.sealed = true; clear(); location.href = location.pathname + (app.dev ? '?dev' : '') }}>Erase and start over</Button>
                <Button onClick={() => setSure(false)}>Keep my save</Button>
              </div>
            </div>
          )}
        </div>
        <p class="note"><a href="/" onClick={out(() => setCut(true))}>About Parallax Ascension</a> · <a href="/#credits" onClick={out(() => setCut(true))}>Credits</a></p>
        {cut && <p class="note" role="status">That page can’t be reached. Try again once you’re back online.</p>}
    </Dialog>
  )
}
