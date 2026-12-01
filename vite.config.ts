import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

import { normalizeBasePath } from './src/config/base-path.ts'
import { buildCsp } from './src/config/csp.ts'

const DEFAULT_BASE_PATH = '/NDHU-math-family/'

/** Adds CSP and referrer meta tags to the production HTML only (dev needs inline HMR scripts). */
function securityHeaders(supabaseUrl: string | undefined): Plugin {
  return {
    name: 'security-meta',
    apply: 'build',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: buildCsp(supabaseUrl) },
          injectTo: 'head-prepend',
        },
        {
          tag: 'meta',
          attrs: { name: 'referrer', content: 'strict-origin-when-cross-origin' },
          injectTo: 'head',
        },
      ]
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')

  return {
    base: normalizeBasePath(env.VITE_BASE_PATH ?? DEFAULT_BASE_PATH),
    plugins: [react(), tailwindcss(), securityHeaders(env.VITE_SUPABASE_URL)],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  }
})
