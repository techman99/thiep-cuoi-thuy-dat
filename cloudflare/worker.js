import { DurableObject } from 'cloudflare:workers'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { Buffer } from 'node:buffer'
import seed from '../data/invitation.json'
import { cleanContent, validate } from '../shared/content.js'
import { sessionDurationMs } from '../shared/session.js'
import { withMetadata } from '../server/metadata.js'
import { initializeMusic, musicRequest, tracks } from '../server/music.js'
import { initializeInvitations, invitationId, readInvitation, updateInvitation } from './invitations.js'

const pages = new Set(['/', '/index.html', '/admin', '/admin/', '/admin/index.html'])
const dataPath = '/data/invitation.json'
const noCache = { 'Cache-Control': 'no-store' }
const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { ...noCache, ...headers } })
const error = (status, message) => json({ error: message }, status)

function record(content) {
  const data = cleanContent(content)
  const hash = createHash('sha256').update(JSON.stringify(data)).digest('hex')
  return { data, etag: `"${hash}"` }
}

function sendContent({ data, etag }) {
  // Compression at the edge can turn an ETag into a weak tag that fails If-Match.
  return json(data, 200, { ETag: etag, 'Cache-Control': 'no-store, no-transform' })
}

function cookie(token, lifetime) {
  return `invitation_admin=${token}; Max-Age=${lifetime}; Path=/api; HttpOnly; Secure; SameSite=Strict`
}

async function readJson(request) {
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) return null
  const chunks = []
  let size = 0
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength
    if (size > 24 * 1024) return null
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return null
  }
}

// A single SQLite-backed object serializes edits from all admin sessions.
export class Invitation extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    this.sql.exec('CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, expires INTEGER NOT NULL)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS attempts (ip TEXT PRIMARY KEY, count INTEGER, expires INTEGER NOT NULL)')
    initializeInvitations(ctx.storage, seed)
    this.music = {
      exec: (query, ...args) => this.sql.exec(query, ...args),
      transactionSync: callback => ctx.storage.transactionSync(callback),
    }
    initializeMusic(this.music)
  }

  current(guestPage = false) {
    // Recompute the ETag on every read so direct SQL edits invalidate older drafts.
    const result = record(readInvitation(this.sql))
    if (guestPage && result.data.audio.music !== 'off') {
      result.playlist = tracks(this.music).map(({ id, title }) => ({ id, title }))
    }
    return result
  }

  sessionId(token) {
    return createHmac('sha256', this.env.ADMIN_KEY).update(token).digest('hex')
  }

  getSession(request) {
    const token = request.headers.get('Cookie')?.match(/(?:^|;\s*)invitation_admin=([a-f0-9]{64})(?:;|$)/)?.[1]
    if (!token || !this.env.ADMIN_KEY) return null
    const id = this.sessionId(token)
    const [session] = this.sql.exec('SELECT expires FROM sessions WHERE id = ? AND expires > ?', id, Date.now())
    return session ? { id, expiresAt: session.expires } : null
  }

  login(request, key) {
    const expected = this.env.ADMIN_KEY
    if (!/^\d{6}$/.test(expected)) return error(503, 'Chưa cấu hình mã quản trị trên Cloudflare.')
    const now = Date.now()
    const ip = request.headers.get('CF-Connecting-IP') || 'local'
    this.sql.exec('DELETE FROM attempts WHERE expires <= ?', now)
    const [attempt] = this.sql.exec('SELECT count, expires FROM attempts WHERE ip = ?', ip)
    if (attempt?.count >= 5) {
      return json({ error: 'Bạn đã thử nhiều lần. Vui lòng đợi một phút rồi thử lại.' }, 429,
        { 'Retry-After': String(Math.ceil((attempt.expires - now) / 1000)) })
    }
    if (typeof key !== 'string' || !/^\d{6}$/.test(key) || !timingSafeEqual(Buffer.from(key), Buffer.from(expected))) {
      this.sql.exec('INSERT INTO attempts VALUES (?, 1, ?) ON CONFLICT(ip) DO UPDATE SET count = count + 1',
        ip, now + 60_000)
      return error(401, 'Mã truy cập chưa đúng. Vui lòng thử lại.')
    }
    this.sql.exec('DELETE FROM attempts WHERE ip = ?', ip)
    this.sql.exec('DELETE FROM sessions WHERE expires <= ? OR id = ?', now, this.getSession(request)?.id ?? '')
    const token = randomBytes(32).toString('hex')
    const expiresAt = now + sessionDurationMs
    this.sql.exec('INSERT INTO sessions VALUES (?, ?)', this.sessionId(token), expiresAt)
    return json({ expiresAt }, 200, { 'Set-Cookie': cookie(token, sessionDurationMs / 1000) })
  }

  async fetch(request) {
    const { method } = request
    const { pathname, origin } = new URL(request.url)
    const source = request.headers.get('Origin')
    if (method !== 'GET' && source && source !== origin) return error(403, 'Nguồn yêu cầu không hợp lệ.')
    if (pathname === '/api/music' || pathname.startsWith('/api/music/')) {
      const write = method !== 'GET' && method !== 'HEAD'
      return musicRequest(this.music, request, write && this.getSession(request))
    }
    if (pathname === '/api/session') {
      if (method === 'POST') return this.login(request, (await readJson(request))?.key)
      const session = this.getSession(request)
      if (method === 'GET') return json({ expiresAt: session?.expiresAt ?? null })
      if (method === 'DELETE') {
        if (session) this.sql.exec('DELETE FROM sessions WHERE id = ?', session.id)
        return new Response(null, { status: 204, headers: { ...noCache, 'Set-Cookie': cookie('', 0) } })
      }
    }
    if (pathname === '/api/invitation' && method === 'PUT') {
      const body = await readJson(request)
      if (!this.getSession(request)) return error(401, 'Phiên đã hết hạn. Hãy nhập lại mã để tiếp tục.')
      const problem = validate(body)
      if (problem) return error(400, problem.message)
      // Never yield between checking the previous version and writing the replacement.
      const current = this.current()
      if (request.headers.get('If-Match') !== current.etag) {
        return error(412, 'Thiệp đã được sửa ở nơi khác. Hãy sao chép phần bạn vừa sửa trước khi tải lại trang.')
      }
      const saved = record(body)
      if (saved.etag !== current.etag) updateInvitation(this.sql, saved.data)
      return sendContent(saved)
    }
    return error(405, 'Phương thức không được hỗ trợ.')
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const { pathname } = url
    const invitation = env.INVITATION.getByName(invitationId)
    if (pathname.startsWith('/api/')) return invitation.fetch(request)
    if (pathname !== dataPath && !pages.has(pathname)) return env.ASSETS.fetch(request)
    if (!['GET', 'HEAD'].includes(request.method)) return error(405, 'Phương thức không được hỗ trợ.')
    if (pathname === dataPath) return sendContent(await invitation.current())
    const [template, { data, playlist }] = await Promise.all([
      env.ASSETS.fetch(new URL('/index.html', url)), invitation.current(!pathname.startsWith('/admin')),
    ])
    const html = withMetadata(await template.text(), data, url.origin, playlist)
    return new Response(html, { headers: { ...noCache, 'Content-Type': 'text/html; charset=UTF-8' } })
  },
}
