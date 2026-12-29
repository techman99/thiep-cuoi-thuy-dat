import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { createApi, readContent } from './api.js'
import { withMetadata } from './metadata.js'

if (existsSync('.env')) process.loadEnvFile('.env')
const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8')
const app = express()
app.disable('x-powered-by')
app.use(createApi())
app.get(['/', '/index.html', '/admin', '/admin/index.html'], (req, res) => {
  res.set('Cache-Control', 'no-store')
  try {
    res.send(withMetadata(html, readContent().data, process.env.SITE_URL))
  } catch {
    // Render the React error screen even if a manual edit broke the JSON.
    res.send(html)
  }
})
app.use(express.static(dist, { index: false }))
const port = Number(process.env.PORT || 3000)
const host = process.env.HOST || '127.0.0.1'
app.listen(port, host, () => console.log(`Thiệp cưới · http://${host}:${port}/`))
