import { useEffect, useState } from 'preact/hooks'
import { Sign } from './key'
import { Button } from './kit'
import { lone } from './lone'

/** All there is to see in a second window. */
export function Elsewhere({ take }: { take: () => void }) {
  const [asked, setAsked] = useState(false)
  const [pad, setPad] = useState<string>()
  const go = () => { setAsked(true); take() }
  useEffect(() => (asked ? undefined : lone(go, setPad)), [asked])
  return (
    <div class="veil">
      <div class="modal">
        <h2>Parallax Ascension is open in another window</h2>
        <p class="note">Only one window can play at a time.</p>
        <Button kind="main" disabled={asked} onClick={go}>Play here {pad !== undefined && <Sign of="confirm" id={pad} />}</Button>
      </div>
    </div>
  )
}
