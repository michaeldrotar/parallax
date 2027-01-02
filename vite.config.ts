import { studio } from 'stay-put-games/local'
import { offline } from 'stubworks/offline'
import { defineConfig, type Plugin } from 'vite'
import { pictureOf, PLACES } from './src/data/places'

/** Serve /play, /privacy, /admin and /moved without a trailing slash, as the website does. */
const cleanUrls: Plugin = {
  name: 'clean-urls',
  configureServer: (s) => void s.middlewares.use(rewrite),
  configurePreviewServer: (s) => void s.middlewares.use(rewrite),
}
function rewrite(req: { url?: string }, _res: unknown, next: () => void) {
  if (req.url) req.url = req.url.replace(/^\/(play|privacy|admin|moved)(?=$|\?)/, '/$1/')
  next()
}

export default defineConfig({
  plugins: [studio(), cleanUrls, offline({ pages: { '/play': 'play/index.html' }, also: Object.values(PLACES).map(pictureOf) })],
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      input: ['index.html', 'play/index.html', 'privacy/index.html', 'admin/index.html', 'moved/index.html'],
      // Browsers keep a script with other characters at twice its size.
      output: { charset: 'ascii' },
    },
  },
})
