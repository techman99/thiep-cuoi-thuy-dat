import { mkdirSync, copyFileSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { contentFile, createApi, readContent } from './server/api.js'
import { defaultKey } from './server/key.js'
import { withMetadata } from './server/metadata.js'

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const pages = mode === 'pages'
  const base = pages ? env.PAGES_BASE || '/thiep-cuoi-thuy-dat/' : '/'
  return {
    base,
    build: { outDir: pages ? 'dist-pages' : 'dist' },
    define: { __PAGES_KEY__: JSON.stringify(pages ? defaultKey : null) },
    server: {
      watch: { ignored: ['**/data/**'] },
      fs: { deny: ['.env', '.env.*', '**/.dev.vars*', '**/.wrangler/**', '**/.git/**', '**/.test-output/**', '**/.admin-sessions*', '**/.music.sqlite*', '**/server/**', '**/vite.config.js', '**/*.{crt,pem}'] },
    },
    plugins: [
      react(),
      {
        name: 'invitation',
        configureServer(server) {
          // Register before Vite's static files and SPA fallback.
          server.middlewares.use(createApi({ key: env.ADMIN_KEY }))
        },
        transformIndexHtml(html) {
          if (command === 'build' && !pages) return html
          const site = pages ? `https://techman99.github.io${base}` : env.SITE_URL
          try {
            return withMetadata(html, readContent().data, site)
          } catch (error) {
            if (command === 'build') throw error
            return html
          }
        },
        writeBundle() {
          if (!pages) return
          mkdirSync('dist-pages/admin', { recursive: true })
          mkdirSync('dist-pages/data', { recursive: true })
          copyFileSync('dist-pages/index.html', 'dist-pages/admin/index.html')
          copyFileSync(contentFile, 'dist-pages/data/invitation.json')
        },
      },
    ],
  }
})
