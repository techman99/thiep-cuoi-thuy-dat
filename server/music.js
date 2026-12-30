import { audioType, maxTitle, maxTrackBytes, maxTracks, musicFormats } from '../shared/music.js'

// Use the same statements on Cloudflare's Durable Object and local SQLite.
// The chunk size is part of the on-disk format. Only fetch chunks in the requested range.
const chunkBytes = 256 * 1024
const json = (value, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } })
const error = (status, message) => json({ error: message }, status)
const tooBig = () => error(413, 'Mỗi bài nhạc tối đa 16 MB.')
const invalidTitle = () => error(400, 'Tên bài nhạc phải có từ 1 đến 80 ký tự.')
const titleOf = value => typeof value === 'string' && value.trim().length <= maxTitle &&
  !/[\x00-\x1f\x7f]/.test(value) && value.trim()

export function initializeMusic(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS music_tracks (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, position INTEGER NOT NULL
  ) STRICT`)
  db.exec(`CREATE TABLE IF NOT EXISTS music_chunks (
    track TEXT NOT NULL REFERENCES music_tracks(id) ON DELETE CASCADE,
    part INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY(track, part)
  ) STRICT`)
}

export function tracks(db) {
  return [...db.exec('SELECT id, title, type, size FROM music_tracks ORDER BY position')]
}

async function upload(db, request, url) {
  const title = titleOf(url.searchParams.get('title'))
  if (!title) return invalidTitle()
  const size = Number(request.headers.get('content-length'))
  if (size > maxTrackBytes) return tooBig()
  if (!request.body || !/^(audio\/|application\/octet-stream)/i.test(request.headers.get('content-type') || '')) {
    return error(415, 'Hãy chọn tệp âm thanh.')
  }
  let length = 0
  const parts = []
  for await (const part of request.body) {
    length += part.byteLength
    if (length > maxTrackBytes) return tooBig()
    parts.push(part)
  }
  const data = new Uint8Array(length)
  let at = 0
  for (const part of parts) {
    data.set(part, at)
    at += part.length
  }
  const type = audioType(data)
  if (!type) return error(415, 'Tệp không hợp lệ. Hãy chọn định dạng ' + musicFormats + '.')
  const id = crypto.randomUUID()
  return db.transactionSync(() => {
    const [row] = db.exec('SELECT count(*) AS total, coalesce(max(position),0) AS last FROM music_tracks')
    if (row.total >= maxTracks) return error(409, 'Danh sách đã đủ ' + maxTracks + ' bài.')
    db.exec('INSERT INTO music_tracks VALUES (?, ?, ?, ?, ?)', id, title, type, length, row.last + 1)
    for (let pos = 0; pos < length; pos += chunkBytes) {
      db.exec('INSERT INTO music_chunks VALUES (?, ?, ?)', id, pos / chunkBytes, data.subarray(pos, pos + chunkBytes))
    }
    return json({ tracks: tracks(db) }, 201)
  })
}

// iOS often probes bytes 0-1 before it starts playing.
function byteRange(header, size) {
  if (!header) return [0, size - 1]
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header)
  if (!match || (!match[1] && !match[2])) return null
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  return start <= end ? [start, end] : null
}

function streamTrack(db, id, request, track) {
  const { size, type } = track
  const range = request.headers.get('range')
  const bounds = byteRange(range, size)
  if (!bounds) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } })
  const [start, end] = bounds
  const length = end - start + 1
  const headers = {
    'Accept-Ranges': 'bytes', 'Content-Type': type, 'Content-Length': String(length),
    'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cache-Control': 'private, max-age=3600, no-transform',
  }
  if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`
  const init = { headers, status: range ? 206 : 200 }
  if (request.method === 'HEAD') return new Response(null, init)

  let pos = start
  const body = new ReadableStream({
    pull(controller) {
      const [row] = db.exec('SELECT bytes FROM music_chunks WHERE track = ? AND part = ?', id, Math.floor(pos / chunkBytes))
      if (!row) throw new Error('Bài nhạc không còn tồn tại.')
      const offset = pos % chunkBytes
      const bytes = new Uint8Array(row.bytes).subarray(offset, offset + end - pos + 1)
      pos += bytes.length
      controller.enqueue(bytes)
      if (pos > end) controller.close()
    },
  })
  // Workers calculates Content-Length from its stream; a normal stream would be chunked.
  if (globalThis.FixedLengthStream) {
    const stream = new FixedLengthStream(length)
    body.pipeTo(stream.writable).catch(() => {}) // listeners can seek or stop mid-stream
    return new Response(stream.readable, init)
  }
  return new Response(body, init)
}

export async function musicRequest(db, request, authenticated) {
  const url = new URL(request.url)
  const { method } = request
  const read = method === 'GET' || method === 'HEAD'
  if (!read) {
    const source = request.headers.get('origin')
    if (source && source !== url.origin) return error(403, 'Nguồn yêu cầu không hợp lệ.')
    if (!authenticated) return error(401, 'Phiên đã hết hạn. Hãy nhập lại mã để tiếp tục.')
  }
  if (url.pathname === '/api/music') {
    if (method === 'GET') return json({ tracks: tracks(db) })
    if (method === 'POST') return upload(db, request, url)
    return error(405, 'Phương thức không được hỗ trợ.')
  }
  const id = /^\/api\/music\/([0-9a-f-]{36})$/.exec(url.pathname)?.[1]
  const missing = () => error(404, 'Không tìm thấy bài nhạc. Hãy tải lại danh sách.')
  if (!id) return missing()
  const title = titleOf(url.searchParams.get('title'))
  const move = url.searchParams.get('move')
  const [track] = db.exec('SELECT size, type, position FROM music_tracks WHERE id = ?', id)
  if (!track) return missing()
  if (read) return streamTrack(db, id, request, track)
  return db.transactionSync(() => {
    if (method === 'DELETE') {
      db.exec('DELETE FROM music_chunks WHERE track = ?', id)
      db.exec('DELETE FROM music_tracks WHERE id = ?', id)
    } else if (method === 'PATCH') {
      if (move === 'up' || move === 'down') {
        const [other] = db.exec(move === 'up'
          ? 'SELECT id, position FROM music_tracks WHERE position < ? ORDER BY position DESC LIMIT 1'
          : 'SELECT id, position FROM music_tracks WHERE position > ? ORDER BY position LIMIT 1', track.position)
        if (other) {
          db.exec('UPDATE music_tracks SET position = ? WHERE id = ?', other.position, id)
          db.exec('UPDATE music_tracks SET position = ? WHERE id = ?', track.position, other.id)
        }
      } else if (title) db.exec('UPDATE music_tracks SET title = ? WHERE id = ?', title, id)
      else return invalidTitle()
    } else return error(405, 'Phương thức không được hỗ trợ.')
    return json({ tracks: tracks(db) })
  })
}
