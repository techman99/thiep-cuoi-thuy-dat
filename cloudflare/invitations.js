import { cleanContent, fields, validate } from '../shared/content.js'

export const invitationId = 'wedding'

// Only the editor schema supplies SQL identifiers. All invitation values are bound.
const columns = Object.entries(fields).flatMap(([group, definitions]) =>
  Object.entries(definitions).map(([key, field]) => ({
    group, key, field,
    name: group + '_' + key.replace(/[A-Z]/g, letter => '_' + letter.toLowerCase()),
  })))

// Data Studio writes bypass the HTTP validator. Enforce the main field rules here too.
function definition({ name, field }) {
  const checks = [`length(${name}) <= ${field.max ?? 10}`]
  if (field.required) checks.push(`trim(${name}) <> ''`)
  if (!field.lines) checks.push(`instr(${name}, char(10)) = 0`)
  if (field.choices) checks.push(`${name} IN ('${field.choices.join("', '")}')`)
  if (field.type === 'date') {
    checks.push(`(${name} = '' OR (${name} GLOB '[1-9]???-??-??' AND date(${name}, '+0 days') IS ${name}))`)
  }
  if (field.type === 'time') {
    checks.push(`(${name} = '' OR (${name} GLOB '[0-2][0-9]:[0-5][0-9]' AND ${name} < '24:00'))`)
  }
  return `${name} TEXT NOT NULL CHECK (${checks.join(' AND ')})`
}

const createTable = `CREATE TABLE IF NOT EXISTS invitations (
  id TEXT PRIMARY KEY CHECK (id = '${invitationId}'),
  ${columns.map(definition).join(',\n  ')}
) STRICT`
const insert = `INSERT INTO invitations (id, ${columns.map(c => c.name).join(', ')})
  VALUES (?, ${columns.map(() => '?').join(', ')})`
const update = `UPDATE invitations SET ${columns.map(c => c.name + ' = ?').join(', ')} WHERE id = ?`
const values = data => columns.map(({ group, key }) => data[group][key])

export function initializeInvitations(storage, seed) {
  const { sql } = storage
  storage.transactionSync(() => {
    sql.exec(createTable)
    const [existing] = sql.exec('SELECT 1 FROM invitations WHERE id = ?', invitationId)
    if (existing) return

    // Preserve the last online edit, including edits made while the build ran.
    // Keep the original KV entry untouched as a pre-migration backup.
    const legacy = storage.kv.get('invitation')
    const data = legacy === undefined ? seed : legacy.data
    const problem = validate(data)
    if (problem) throw new Error(problem.message)
    sql.exec(insert, invitationId, ...values(cleanContent(data)))
  })
}

export function readInvitation(sql) {
  const row = sql.exec('SELECT * FROM invitations WHERE id = ?', invitationId).one()
  const data = {}
  for (const { group, key, name } of columns) {
    data[group] ??= {}
    data[group][key] = row[name]
  }
  return data
}

export function updateInvitation(sql, data) {
  sql.exec(update, ...values(data), invitationId)
}
