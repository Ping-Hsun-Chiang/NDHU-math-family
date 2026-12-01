// GitHub Pages has no SPA fallback. Serving a copy of index.html as 404.html
// lets deep links (e.g. /NDHU-math-family/families/xxx) boot the React app,
// which then resolves the route client-side.
import { copyFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const dist = resolve(import.meta.dirname, '..', 'dist')
const source = resolve(dist, 'index.html')

if (!existsSync(source)) {
  console.error('dist/index.html not found. Run "vite build" first.')
  process.exit(1)
}

copyFileSync(source, resolve(dist, '404.html'))
console.log('Created dist/404.html for GitHub Pages SPA fallback.')
