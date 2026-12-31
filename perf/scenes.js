// Ready-made moments of Parallax Ascension. `?dev&phase=N&at=F` opens a phase part of the way through, on local copies and for admins.
const scene = (phase, at, then) => {
  const path = `/play?dev&phase=${phase}&at=${at}`
  return {
    path,
    enter: async (page) => {
      // The same dice every time, from the first line that runs.
      await page.addInitScript(() => {
        let a = 7
        Math.random = () => {
          a = (a + 0x6d2b79f5) | 0
          let t = Math.imul(a ^ (a >>> 15), 1 | a)
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296
        }
      })
      await page.goto(new URL(path, page.url()).href, { waitUntil: 'load' })
      // A guide opens by itself after a while, unless it has been read.
      const guide = page.getByRole('dialog')
      await page.getByRole('button', { name: 'Help' }).waitFor()
      await page.keyboard.press('h')
      await guide.waitFor()
      await page.keyboard.press('Escape')
      await guide.waitFor({ state: 'hidden' })
      if (then) await page.evaluate(then)
      // Until the music has all its instruments in and any words over the scene are gone.
      await page.waitForTimeout(14000)
    },
  }
}

/** A hand that never rests: it sweeps the gas together and lets go every few seconds. */
const sweep = () => {
  const view = document.querySelector('canvas')
  view.setPointerCapture = () => {}
  const from = performance.now()
  const send = (type) => {
    const t = (performance.now() - from) / 1000
    view.dispatchEvent(new PointerEvent(type, {
      pointerId: 1, pointerType: 'mouse', buttons: type === 'pointerup' ? 0 : 1, bubbles: true,
      clientX: innerWidth * (0.5 + 0.22 * Math.sin(t * 1.3)), clientY: innerHeight * (0.5 + 0.25 * Math.sin(t * 1.9)),
    }))
  }
  send('pointerdown')
  setInterval(() => send('pointermove'), 16)
  setInterval(() => { send('pointerup'); send('pointerdown') }, 3300)
}

export default {
  'The Rally': scene(3, 0.6),
  'The Reactor': scene(5, 0.6),
  'Late Red Giant': scene(8, 0.9),
  'Supernova, played by hand': scene(9, 0.6, sweep),
}
