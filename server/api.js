import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { cleanContent, validate } from '../shared/content.js'
import { sessionDurationMs } from '../shared/session.js'
import { defaultKey, keyVerifier } from './key.js'
import { localMusic } from './localMusic.js'

export const contentFile = fileURLToPath(new URL('../data/invitation.json', import.meta.url))
const loginWindow = 60_000
const cookieName = 'invitation_admin'

function cookieOptions(req) {
  return {
    path: '/api', httpOnly: true, sameSite: 'strict',
    secure: req.secure || req.get('x-forwarded-proto') === 'https',
  }
}

export function readContent(file = contentFile) {
  const contents = readFileSync(file, 'utf8')
  const data = JSON.parse(contents.replace(/^\uFEFF/, ''))
  const error = validate(data)
  if (error) throw new Error(error.message)
  const version = createHash('sha256').update(contents).digest('hex')
  return { data: cleanContent(data), etag: `"${version}"` }
}

function writeJson(file, data) {
  // Keep the previous JSON intact if writing fails. The rename is on the same volume.
  const temp = `${file}.${randomUUID()}.tmp`
  try {
    writeFileSync(temp, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
    renameSync(temp, file)
  } finally {
    rmSync(temp, { force: true })
  }
}

export function createApi({ file = contentFile, key = process.env.ADMIN_KEY } = {}) {
  const router = express()
  router.disable('x-powered-by')
  const verify = keyVerifier(key)
  const sessionFile = join(dirname(file), '.admin-sessions.json')
  const attempts = new Map()
  const parse = express.json({ limit: '24kb' })

  // Store only digests. A change of admin key also invalidates existing sessions.
  function sessionId(token) {
    return createHmac('sha256', key ?? defaultKey.hash).update(token).digest('hex')
  }

  function readSessions() {
    return existsSync(sessionFile) ? JSON.parse(readFileSync(sessionFile, 'utf8')) : {}
  }

  function currentSession(req) {
    const token = req.get('cookie')?.split(';').map(pair => pair.trim())
      .find(pair => pair.startsWith(cookieName + '='))?.slice(cookieName.length + 1)
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return null
    const id = sessionId(token)
    const expiresAt = readSessions()[id]
    return Number.isSafeInteger(expiresAt) && expiresAt > Date.now() ? { id, expiresAt } : null
  }

  router.use(['/api', '/data/invitation.json'], (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })

  function sendContent(res) {
    const { data, etag } = readContent(file)
    res.set('ETag', etag).json(data)
  }

  router.get('/data/invitation.json', (req, res) => sendContent(res))
  router.use('/api/music', localMusic(join(dirname(file), '.music.sqlite'), currentSession))

  router.get('/api/session', (req, res) => {
    res.json({ expiresAt: currentSession(req)?.expiresAt ?? null })
  })

  router.post('/api/session', parse, async (req, res) => {
    const now = Date.now()
    for (const [ip, entry] of attempts) if (entry.until <= now) attempts.delete(ip)
    const ip = req.socket.remoteAddress
    const entry = attempts.get(ip) ?? { count: 0, until: now + loginWindow }
    if (entry.count >= 5) {
      res.set('Retry-After', String(Math.ceil((entry.until - now) / 1000)))
      return res.status(429).json({ error: 'Bạn đã thử nhiều lần. Vui lòng đợi một phút rồi thử lại.' })
    }
    entry.count++
    attempts.set(ip, entry)
    if (!await verify(req.body?.key)) {
      return res.status(401).json({ error: 'Mã truy cập chưa đúng. Vui lòng thử lại.' })
    }
    attempts.delete(ip)
    const sessions = readSessions()
    for (const [id, expiry] of Object.entries(sessions)) {
      if (expiry <= now) delete sessions[id]
    }
    const previous = currentSession(req)
    if (previous) delete sessions[previous.id]
    const token = randomBytes(32).toString('hex')
    const expiresAt = Date.now() + sessionDurationMs
    sessions[sessionId(token)] = expiresAt
    writeJson(sessionFile, sessions)
    res.cookie(cookieName, token, { ...cookieOptions(req), maxAge: sessionDurationMs })
    res.json({ expiresAt })
  })

  function requireSession(req, res, next) {
    if (!currentSession(req)) {
      return res.status(401).json({ error: 'Phiên đã hết hạn. Hãy nhập lại mã để tiếp tục.' })
    }
    next()
  }

  router.delete('/api/session', (req, res) => {
    const session = currentSession(req)
    if (session) {
      const sessions = readSessions()
      delete sessions[session.id]
      writeJson(sessionFile, sessions)
    }
    res.clearCookie(cookieName, cookieOptions(req))
    res.sendStatus(204)
  })

  router.put('/api/invitation', requireSession, parse, (req, res) => {
    const error = validate(req.body)
    if (error) return res.status(400).json({ error: error.message })
    // No asynchronous gap between the version check and the replacement.
    if (req.get('if-match') !== readContent(file).etag) {
      return res.status(412).json({ error: 'Thiệp đã được sửa ở nơi khác. Hãy sao chép phần bạn vừa sửa trước khi tải lại trang.' })
    }
    writeJson(file, cleanContent(req.body))
    sendContent(res)
  })

  router.use((err, req, res, next) => {
    if (err.status === 400 || err.status === 413) {
      return res.status(err.status).json({ error: 'Dữ liệu gửi lên không hợp lệ.' })
    }
    console.error('Lỗi xử lý thiệp:', err.message)
    res.status(500).json({ error: 'Không thể đọc hoặc ghi tệp thiệp. Vui lòng kiểm tra máy chủ.' })
  })
  return router
}
