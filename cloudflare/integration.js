import assert from 'node:assert/strict'
import { test } from 'node:test'
import { unstable_dev } from 'wrangler'
import { readContent } from '../server/api.js'
import { sessionDurationMs } from '../shared/session.js'

async function checkMusic(request, cookie) {
  const list = async () => (await (await request('/api/music')).json()).tracks
  const headers = { Cookie: cookie, 'Content-Type': 'audio/wav' }
  const bytes = Buffer.alloc(768 * 1024 + 57)
  bytes.write('RIFF')
  bytes.write('WAVEfmt ', 8)
  for (let i = 32; i < bytes.length; i++) bytes[i] = i % 251
  const upload = (title, body, auth = headers) => request('/api/music?title=' + encodeURIComponent(title),
    { method: 'POST', headers: auth, body })
  // The dev proxy may drop a large request when it is rejected before the body is read.
  const small = bytes.subarray(0, 256)
  assert.deepEqual(await list(), [])
  assert.equal((await upload('A', small, {})).status, 401)
  assert.equal((await upload('A', small, { ...headers, Origin: 'https://other.example' })).status, 403)
  assert.equal((await upload('A', 'fake audio')).status, 415)
  assert.equal((await upload('   ', small)).status, 400)
  assert.equal((await upload('Sen & nắng', bytes)).status, 201)
  assert.equal((await upload('B', bytes.subarray(0, 12345))).status, 201)
  const items = await list()
  assert.deepEqual(items.map(t => t.title), ['Sen & nắng', 'B'])
  const url = '/api/music/' + items[0].id
  const full = await request(url)
  assert.equal(full.headers.get('content-type'), 'audio/wav')
  assert.equal(full.headers.get('accept-ranges'), 'bytes')
  assert.ok(bytes.equals(Buffer.from(await full.arrayBuffer())))
  assert.equal((await request(url, { method: 'HEAD' })).status, 200)
  for (const [range, start, end] of [['0-1', 0, 1], ['262140-262150', 262140, 262150],
    ['-30', bytes.length - 30, bytes.length - 1], ['256-', 256, bytes.length - 1]]) {
    const part = await request(url, { headers: { Range: 'bytes=' + range } })
    assert.equal(part.status, 206)
    assert.equal(part.headers.get('content-range'), 'bytes ' + start + '-' + end + '/' + bytes.length)
    assert.ok(bytes.subarray(start, end + 1).equals(Buffer.from(await part.arrayBuffer())))
  }
  for (const range of ['123-12', '0-1,4-6', '9000000-', '-0']) {
    assert.equal((await request(url, { headers: { Range: 'bytes=' + range } })).status, 416)
  }
  assert.equal((await request(url + '?move=down', { method: 'PATCH' })).status, 401)
  assert.equal((await request(url + '?move=down', { method: 'PATCH', headers })).status, 200)
  assert.equal((await request(url + '?title=C', { method: 'PATCH', headers })).status, 200)
  assert.deepEqual((await list()).map(t => t.title), ['B', 'C'])
  assert.equal((await request(url, { method: 'DELETE' })).status, 401)
  assert.equal((await request(url, { method: 'DELETE', headers })).status, 200)
  assert.equal((await request(url)).status, 404)
  assert.deepEqual((await list()).map(t => t.title), ['B'])
}

test('Cloudflare serves the invitation, saves authenticated edits and protects newer versions', async t => {
  const worker = await unstable_dev('cloudflare/worker.js', {
    config: 'wrangler.jsonc', local: true, persist: false, port: 0, logLevel: 'error',
    vars: { ADMIN_KEY: '518264' },
    experimental: {
      disableExperimentalWarning: true, disableDevRegistry: true, showInteractiveDevSession: false, watch: false,
    },
  })
  t.after(() => worker.stop())
  const request = (path, options) => worker.fetch(path, options)
  const login = key => request('/api/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }),
  })
  const save = (data, version, cookie = '') => request('/api/invitation', {
    method: 'PUT', headers: { 'Content-Type': 'application/json', 'If-Match': version, Cookie: cookie },
    body: JSON.stringify(data),
  })

  const first = await request('/data/invitation.json')
  let version = first.headers.get('etag')
  const data = await first.json()
  assert.equal(first.headers.get('cache-control'), 'no-store, no-transform')
  assert.ok(version)
  assert.deepEqual(data, readContent().data)
  for (const path of ['/', '/admin', '/admin/']) {
    const html = await (await request(path)).text()
    assert.match(html, /og:title/)
    assert.match(html, /src="\/assets\//)
    assert.doesNotMatch(html, /techman99\.github\.io|<!--invitation-meta-->/)
  }
  assert.equal((await request('/art/couple.webp')).status, 200)
  assert.equal((await save(data, version)).status, 401)
  assert.equal((await login('000111')).status, 401)
  const auth = await login('518264')
  const header = auth.headers.get('set-cookie')
  assert.match(header, /Max-Age=259200;.*HttpOnly; Secure; SameSite=Strict/)
  const cookie = header.split(';')[0]
  const session = await auth.json()
  assert.ok(Math.abs(session.expiresAt - Date.now() - sessionDurationMs) < 10_000)
  assert.deepEqual(await (await request('/api/session', { headers: { Cookie: cookie } })).json(), session)
  await t.test('Only admins can manage music and guests can seek across SQLite chunks', () => checkMusic(request, cookie))
  data.audio = { music: 'auto', effects: 'alone' }
  const auto = await save(data, version, cookie)
  assert.equal(auto.status, 200)
  version = auto.headers.get('etag')
  assert.match(await (await request('/')).text(), /&quot;playlist&quot;:\[\{&quot;id&quot;/)
  assert.doesNotMatch(await (await request('/admin')).text(), /&quot;playlist&quot;/)
  assert.equal((await request('/data/invitation.json')).headers.get('etag'), version)
  assert.equal((await save({}, version, cookie)).status, 400)

  data.groom.name = 'Kiểm Thử'
  data.audio = { music: 'off', effects: 'always' }
  const writes = await Promise.all([save(data, version, cookie), save(data, version, cookie)])
  assert.deepEqual(writes.map(r => r.status).sort(), [200, 412])
  assert.deepEqual(await (await request('/data/invitation.json')).json(), data)
  assert.match(await (await request('/')).text(), /Kiểm Thử/)
  assert.doesNotMatch(await (await request('/')).text(), /&quot;playlist&quot;/)
  const updated = writes.find(r => r.ok).headers.get('etag')
  assert.notEqual(updated, version)
  const unchanged = await save(data, updated, cookie)
  assert.equal(unchanged.status, 200)
  assert.equal(unchanged.headers.get('etag'), updated)
  assert.equal(unchanged.headers.get('cache-control'), 'no-store, no-transform')
  const logout = await request('/api/session', { method: 'DELETE', headers: { Cookie: cookie } })
  assert.equal(logout.status, 204)
  assert.equal((await save(data, updated, cookie)).status, 401)
  for (let i = 0; i < 5; i++) assert.equal((await login('000111')).status, 401)
  assert.equal((await login('518264')).status, 429)
})
