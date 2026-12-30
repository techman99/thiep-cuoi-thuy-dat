import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createApi, readContent } from '../server/api.js'
import { withMetadata } from '../server/metadata.js'
import { cleanContent, printDetails, validate } from '../shared/content.js'
import { editInvitation, lunarDate } from '../src/editInvitation.js'

const original = readContent().data

test('A reception date fills the Vietnamese lunar date, including leap months and the lunar new year', () => {
  const edited = editInvitation(original, 'reception', 'date', '2027-02-21')
  assert.equal(edited.reception.lunar, 'Nhằm ngày 16 tháng 01 năm Đinh Mùi')
  assert.equal(printDetails(edited).partyLunar, edited.reception.lunar)
  assert.equal(lunarDate('2025-07-25'), 'Nhằm ngày 01 tháng 06 nhuận năm Ất Tỵ')
  assert.equal(lunarDate('2027-02-05'), 'Nhằm ngày 29 tháng 12 năm Bính Ngọ')
  assert.equal(lunarDate('2027-02-06'), 'Nhằm ngày 01 tháng 01 năm Đinh Mùi')
  assert.equal(lunarDate('2027-02-31'), '')
  const manual = editInvitation(edited, 'reception', 'lunar', 'Ngày âm viết tay')
  assert.equal(editInvitation(manual, 'reception', 'time', '13:00').reception.lunar, 'Ngày âm viết tay')
  assert.equal(editInvitation(manual, 'reception', 'date', '').reception.lunar, '')
  assert.equal(printDetails(editInvitation(edited, 'reception', 'lunar', '')).partyLunar, '')
})

test('Existing files use the ceremony date until the envelope date is set independently', () => {
  const data = structuredClone(original)
  delete data.invitation.envelopeDate
  assert.equal(validate(data), null)
  assert.deepEqual(printDetails(data).envelopeDate, printDetails(data).date)
  const changed = cleanContent(editInvitation(data, 'invitation', 'envelopeDate', '2028-10-24'))
  assert.equal(printDetails(changed).envelopeDate.short, '24.10.2028')
  assert.deepEqual(changed.ceremony, cleanContent(original).ceremony)
  assert.deepEqual(changed.reception, cleanContent(original).reception)
  changed.invitation.envelopeDate = '2027-02-29'
  assert.equal(validate(changed)?.key, 'envelopeDate')
})

test('Printed names, placeholders and dates all follow edited fields', () => {
  const data = structuredClone(original)
  data.bride = { ...data.bride, name: 'Hồng Thủy', surname: 'Lê' }
  data.groom.name = 'Tiến Đạt'
  data.ceremony = { ...data.ceremony, date: '2028-02-29', title: 'Lễ Thành Hôn', lunar: 'Ngày âm lịch' }
  data.ceremony.announcement = 'Báo tin {le}'
  data.thanks.message = '{coDau} và {chuRe}'
  data.reception = { ...data.reception, date: '', lunar: '' }
  const details = printDetails(data)
  assert.equal(details.initials, 'T & Đ')
  assert.equal(details.bride.full, 'Lê Hồng Thủy')
  assert.equal(details.thankYou, 'Thủy và Đạt')
  assert.equal(details.announcement, 'Báo tin Lễ Thành Hôn')
  assert.equal(details.date.short, '29.02.2028')
  assert.deepEqual(details.party, details.date)
  assert.equal(details.partyLunar, 'Ngày âm lịch')
  data.reception.date = '2028-03-01'
  assert.equal(printDetails(data).party.short, '01.03.2028')
  assert.equal(printDetails(data).partyLunar, '')
})

test('The two display names can use a surname or middle name independently of the ceremony', () => {
  const data = structuredClone(original)
  data.bride = { ...data.bride, surname: 'Nguyễn Thị', name: 'Thuỷ', nameStyle: 'family' }
  data.groom = { ...data.groom, surname: 'Nguyễn Hoàng', name: 'Đạt', nameStyle: 'middle' }
  data.thanks.message = '{coDau} và {chuRe}'
  const saved = cleanContent(data)
  assert.equal(validate(saved), null)
  const details = printDetails(saved)
  assert.equal(details.couple, 'Nguyễn Thuỷ & Hoàng Đạt')
  assert.equal(details.bride.prefix, 'Nguyễn')
  assert.equal(details.bride.full, 'Nguyễn Thị Thuỷ')
  assert.equal(details.groom.full, 'Nguyễn Hoàng Đạt')
  assert.equal(details.thankYou, 'Thuỷ và Đạt')
  assert.equal(details.initials, 'T & Đ')
  assert.match(withMetadata('<!--invitation-meta-->', saved), /Nguyễn Thuỷ &amp; Hoàng Đạt/)
  data.bride.nameStyle = 'middle'
  assert.equal(printDetails(data).bride.displayName, 'Thị Thuỷ')
})

test('Old invitations keep the entered name, including multi-word names', () => {
  const data = structuredClone(original)
  delete data.bride.nameStyle
  delete data.groom.nameStyle
  data.bride.surname = 'Nguyễn'
  data.bride.name = 'Thị Thuỷ'
  assert.equal(validate(data), null)
  assert.equal(cleanContent(data).bride.nameStyle, 'name')
  assert.equal(printDetails(data).bride.displayName, 'Thị Thuỷ')
  data.bride.nameStyle = 'family'
  assert.equal(printDetails(data).bride.displayName, 'Nguyễn Thuỷ')
  data.bride.surname = ''
  data.bride.name = 'Thuỷ'
  assert.equal(printDetails(data).bride.displayName, 'Thuỷ')
})

test('Validation rejects invalid dates, times, non-text input, missing names and excessive lines', () => {
  assert.equal(validate(original), null)
  for (const [section, key, value] of [
    ['ceremony', 'date', '2027-02-29'], ['ceremony', 'time', '25:00'],
    ['groom', 'role', {}], ['bride', 'name', '    '], ['bride', 'nameStyle', 'unknown'],
    ['thanks', 'message', '1\n2\n3\n4\n5'], ['reception', 'lunar', 'a'.repeat(90)],
  ]) {
    const draft = structuredClone(original)
    draft[section][key] = value
    assert.equal(validate(draft)?.key, key)
  }
  assert.ok(validate(null))
  assert.ok(validate({}))
})

test('Old JSON gets the sound defaults and only known modes are accepted', () => {
  const data = structuredClone(original)
  delete data.audio
  assert.equal(validate(data), null)
  assert.deepEqual(cleanContent(data).audio, { music: 'auto', effects: 'alone' })
  for (const audio of [null, [], true, { music: 'on' }, { effects: 1 }]) {
    assert.equal(validate({ ...data, audio })?.section, 'audio')
  }
  data.audio = { music: 'off', effects: 'always', extra: true }
  assert.equal(validate(data), null)
  assert.deepEqual(cleanContent(data).audio, { music: 'off', effects: 'always' })
})

test('Only public fields are persisted and HTML metadata is escaped', () => {
  const data = structuredClone(original)
  data.groom.nameStyle = 'name'
  data.groom.name = '<b>"Đạt" & Thủy</b>'
  data.key = 'private'
  data.bride.key = 'private'
  const clean = cleanContent(data)
  assert.equal('key' in clean, false)
  assert.equal('key' in clean.bride, false)
  const html = withMetadata('<!--invitation-meta-->', clean)
  assert.doesNotMatch(html, /<b>/)
  assert.match(html, /&lt;b&gt;&quot;Đạt&quot; &amp; Thủy&lt;\/b&gt;/)
  const metadata = withMetadata('<!--invitation-meta-->', clean, null, [{ id: 'b', title: '"><img src=x>' }])
  assert.doesNotMatch(metadata, /<img/)
  assert.match(metadata, /&lt;img src=x&gt;/)
})

async function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'invitation-test-'))
  const file = join(dir, 'invitation.json')
  const sessionFile = join(dir, '.admin-sessions.json')
  writeFileSync(file, JSON.stringify(original))
  let server
  async function restart(key = '518264') {
    server?.close()
    server = createApi({ file, key }).listen(0, '127.0.0.1')
    await once(server, 'listening')
  }
  await restart()
  t.after(() => {
    server.close()
    rmSync(sessionFile, { force: true })
    unlinkSync(file)
    rmdirSync(dir)
  })
  const request = (path, args) => fetch(`http://127.0.0.1:${server.address().port}${path}`, args)
  const login = key => request('/api/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }),
  })
  const save = (data, version, cookie = '') => request('/api/invitation', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'If-Match': version, Cookie: cookie },
    body: JSON.stringify(data),
  })
  return { file, sessionFile, request, login, save, restart }
}

test('Authenticated updates persist to disk, reject stale versions and stop after logout', async t => {
  const { file, request, login, save } = await fixture(t)
  const first = await request('/data/invitation.json')
  assert.equal(first.headers.get('cache-control'), 'no-store')
  const version = first.headers.get('etag')
  const data = await first.json()
  assert.deepEqual(data, original)
  data.groom.name = 'Minh Đạt'
  assert.equal((await save(data, version)).status, 401)
  assert.equal((await login('000111')).status, 401)
  const cookie = (await login('518264')).headers.get('set-cookie').split(';')[0]
  assert.equal((await save({}, version, cookie)).status, 400)
  assert.deepEqual(readContent(file).data, original)
  const saved = await save(data, version, cookie)
  assert.equal(saved.status, 200)
  const newVersion = saved.headers.get('etag')
  assert.notEqual(newVersion, version)
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), data)
  assert.equal((await save(original, version, cookie)).status, 412)
  assert.deepEqual(await (await request('/data/invitation.json')).json(), data)
  const logout = await request('/api/session', { method: 'DELETE', headers: { Cookie: cookie } })
  assert.equal(logout.status, 204)
  assert.match(logout.headers.get('set-cookie'), /Expires=Thu, 01 Jan 1970/)
  assert.equal((await save(original, newVersion, cookie)).status, 401)
})

test('Admin sessions survive restarts and expire exactly 72 hours after login', async t => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const { request, login, save, restart, sessionFile } = await fixture(t)
  const version = (await request('/data/invitation.json')).headers.get('etag')
  const result = await login('518264')
  const header = result.headers.get('set-cookie')
  assert.match(header, /Max-Age=259200;/)
  assert.match(header, /HttpOnly/)
  assert.match(header, /SameSite=Strict/)
  const cookie = header.split(';')[0]
  const expiresAt = now + 72 * 60 * 60 * 1000
  assert.deepEqual(await result.json(), { expiresAt })
  assert.equal(readFileSync(sessionFile, 'utf8').includes(cookie.split('=')[1]), false)
  const session = async () => (await request('/api/session', { headers: { Cookie: cookie } })).json()
  assert.deepEqual(await (await request('/api/session')).json(), { expiresAt: null })
  await restart()
  now = expiresAt - 1
  assert.deepEqual(await session(), { expiresAt })
  assert.equal((await save(original, version, cookie)).status, 200)
  now = expiresAt
  assert.deepEqual(await session(), { expiresAt: null })
  assert.equal((await save(original, version, cookie)).status, 401)
})

test('Changing the admin key invalidates a remembered session', async t => {
  const { request, login, restart } = await fixture(t)
  const cookie = (await login('518264')).headers.get('set-cookie').split(';')[0]
  await restart('000111')
  const result = await request('/api/session', { headers: { Cookie: cookie } })
  assert.deepEqual(await result.json(), { expiresAt: null })
})

test('The login endpoint limits repeated failures', async t => {
  const { login } = await fixture(t)
  for (let n = 0; n < 5; n++) assert.equal((await login('bad')).status, 401)
  const blocked = await login('518264')
  assert.equal(blocked.status, 429)
  assert.ok(Number(blocked.headers.get('retry-after')) > 0)
})
