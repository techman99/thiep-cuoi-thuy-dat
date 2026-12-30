import { cleanContent, validate } from '../shared/content.js'
import { sessionDurationMs } from '../shared/session.js'

export const base = import.meta.env.BASE_URL
export const staticMode = import.meta.env.MODE === 'pages'
const pagesExpiryKey = `invitation:${base}:adminExpiresAt`

async function request(path, options = {}) {
  let response
  try {
    response = await fetch(base + path, { cache: 'no-store', ...options })
  } catch {
    throw new Error('Không kết nối được máy chủ. Vui lòng thử lại.')
  }
  if (response.status === 204) return
  const body = await response.json().catch(() => null)
  if (!response.ok || !body) {
    const error = new Error(body?.error || 'Không đọc được dữ liệu thiệp.')
    error.status = response.status
    throw error
  }
  return { body, version: response.headers.get('etag') }
}

function content({ body, version }) {
  const problem = validate(body)
  if (problem) throw new Error(problem.message)
  return { data: cleanContent(body), version }
}

export async function loadInvitation() {
  return content(await request('data/invitation.json'))
}

export const trackUrl = id => base + 'api/music/' + id

export async function musicList({ id, file, title, move, remove } = {}) {
  if (staticMode) return []
  const path = 'api/music' + (id ? '/' + id : '')
  const query = new URLSearchParams()
  if (title) query.set('title', title)
  if (move) query.set('move', move)
  const { body } = await request(path + (query.size ? '?' + query : ''), {
    method: file ? 'POST' : remove ? 'DELETE' : id ? 'PATCH' : 'GET',
    ...(file && { headers: { 'Content-Type': 'application/octet-stream' }, body: file }),
  })
  return body.tracks
}

export async function restoreSession() {
  if (staticMode) {
    const expiresAt = Number(localStorage.getItem(pagesExpiryKey))
    const remaining = expiresAt - Date.now()
    if (remaining > 0 && remaining <= sessionDurationMs) return { expiresAt }
    localStorage.removeItem(pagesExpiryKey)
    return null
  }
  const { body } = await request('api/session')
  return body.expiresAt ? body : null
}

export async function login(key) {
  if (staticMode) {
    // Pages has no server or privileged writes. This only gates the offline editor.
    const { salt, iterations, hash } = __PAGES_KEY__
    const encoder = new TextEncoder()
    const secret = await crypto.subtle.importKey('raw', encoder.encode(key), 'PBKDF2', false, ['deriveBits'])
    const bytes = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations }, secret, 256,
    )
    const hex = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
    if (hex !== hash) throw new Error('Mã truy cập chưa đúng. Vui lòng thử lại.')
    const expiresAt = Date.now() + sessionDurationMs
    localStorage.setItem(pagesExpiryKey, String(expiresAt))
    return { expiresAt }
  }
  const { body } = await request('api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key }),
  })
  return body
}

export async function saveInvitation(data, version) {
  return content(await request('api/invitation', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'If-Match': version,
    },
    body: JSON.stringify(data),
  }))
}

export async function logout() {
  if (staticMode) localStorage.removeItem(pagesExpiryKey)
  else await request('api/session', { method: 'DELETE' })
}
