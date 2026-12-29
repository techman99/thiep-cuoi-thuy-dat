import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { initializeInvitations, readInvitation, updateInvitation } from '../cloudflare/invitations.js'
import { readContent } from '../server/api.js'

const seed = readContent().data

// Exercise the same SQL against a real SQLite database, independent of live data.
function database(t, legacy) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  return {
    kv: new Map(legacy ? [['invitation', legacy]] : []),
    sql: {
      exec(query, ...params) {
        const rows = db.prepare(query).all(...params)
        rows.one = () => {
          assert.equal(rows.length, 1)
          return rows[0]
        }
        return rows
      },
    },
    transactionSync(run) {
      db.exec('BEGIN')
      try {
        run()
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
  }
}

test('Existing KV edits migrate once and SQL edits survive restarts and seed changes', t => {
  const data = structuredClone(seed)
  data.invitation.guest = "Bạn O'Neil"
  data.reception.venueType = 'Nhà hàng'
  const storage = database(t, { data, etag: '"old"' })
  const { sql } = storage
  initializeInvitations(storage, seed)
  assert.deepEqual(readInvitation(sql), data)
  const row = sql.exec("SELECT * FROM invitations WHERE id = 'wedding'").one()
  assert.equal(row.invitation_guest, data.invitation.guest)
  assert.equal(row.reception_venue_type, data.reception.venueType)
  assert.equal(row.bride_name_style, data.bride.nameStyle)

  sql.exec("UPDATE invitations SET invitation_guest = ? WHERE id = 'wedding'", 'Khách mới')
  initializeInvitations(storage, {})
  const edited = readInvitation(sql)
  assert.equal(edited.invitation.guest, 'Khách mới')
  edited.thanks.message = 'Trân trọng cảm ơn!'
  updateInvitation(sql, edited)
  initializeInvitations(storage, seed)
  assert.deepEqual(readInvitation(sql), edited)
  assert.deepEqual(storage.kv.get('invitation').data, data)
})

test('New invitations use the seed and reject invalid Data Studio edits', t => {
  const storage = database(t)
  initializeInvitations(storage, seed)
  for (const [column, value] of [
    ['groom_name', ' '], ['bride_name_style', 'unknown'], ['ceremony_date', '2027-02-29'],
    ['reception_time', '24:00'], ['invitation_guest', 'x'.repeat(66)], ['reception_address', null],
  ]) {
    assert.throws(() => storage.sql.exec(`UPDATE invitations SET ${column} = ?`, value), /constraint failed/i)
  }
  assert.deepEqual(readInvitation(storage.sql), seed)
})

test('Invalid legacy data rolls back the migration instead of replacing it with the seed', t => {
  const storage = database(t, { data: {} })
  assert.throws(() => initializeInvitations(storage, seed))
  assert.equal(storage.sql.exec("SELECT name FROM sqlite_schema WHERE name = 'invitations'").length, 0)
  assert.deepEqual(storage.kv.get('invitation').data, {})
})
