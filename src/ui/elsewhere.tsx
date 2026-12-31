import { useState } from 'preact/hooks'
import { Button } from './kit'

/** All there is to see in a second window. */
export function Elsewhere({ take }: { take: () => void }) {
  const [asked, setAsked] = useState(false)
  return (
    <div class="veil">
      <div class="modal">
        <h2>Parallax Ascension is open in another window</h2>
        <p class="note">Only one window can play at a time.</p>
        <Button kind="main" disabled={asked} onClick={() => { setAsked(true); take() }}>Play here</Button>
      </div>
    </div>
  )
}
