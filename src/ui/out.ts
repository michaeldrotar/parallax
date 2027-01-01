/** Whether a page can be reached now. */
export const reached = (url: string) => fetch(url, { method: 'HEAD', mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(5000) }).then(() => true, () => false)

/** Fails unless a script and everything it imports can be loaded. */
export async function whole(url: string, seen = new Set<string>()): Promise<void> {
  if (seen.has(url)) return
  seen.add(url)
  const answer = await fetch(url, { signal: AbortSignal.timeout(20_000) })
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`)
  const imports = (await answer.text()).matchAll(/\b(?:from|import)\s*['"](\.[^'"]+)['"]/g)
  await Promise.all(Array.from(imports, ([, path]) => whole(new URL(path, url).href, seen)))
}
/** Load one of the studio's scripts. When something that it imports fails, Safari never loads it again until the page is reloaded, so that is ruled out first. */
export const fromStudio = async (url: string) => {
  await whole(url)
  return import(/* @vite-ignore */ url)
}

/** Follow a link out of the game. Without a connection the browser would put an error in place of the game, so `cut` is called instead. */
export const out = (cut: () => void) => (e: MouseEvent) => {
  if (e.button || e.ctrlKey || e.metaKey || e.shiftKey) return
  e.preventDefault()
  const { href } = e.currentTarget as HTMLAnchorElement
  void reached(href).then((ok) => (ok ? location.assign(href) : cut()))
}
