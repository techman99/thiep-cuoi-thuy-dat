import { DatabaseSync } from 'node:sqlite'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { initializeMusic, musicRequest } from './music.js'

function openMusic(path) {
  const sql = new DatabaseSync(path)
  const db = {
    exec: (statement, ...args) => sql.prepare(statement).all(...args),
    transactionSync(callback) {
      sql.exec('BEGIN IMMEDIATE')
      try {
        const result = callback()
        sql.exec('COMMIT')
        return result
      } catch (err) {
        sql.exec('ROLLBACK')
        throw err
      }
    },
  }
  initializeMusic(db)
  return db
}

export function localMusic(path, currentSession) {
  let db
  return async (req, res) => {
    db ??= openMusic(path)
    const read = req.method === 'GET' || req.method === 'HEAD'
    const protocol = req.get('x-forwarded-proto') === 'https' ? 'https' : req.protocol
    const request = new Request(protocol + '://' + req.get('host') + req.originalUrl, {
      method: req.method, headers: req.headers,
      ...(!read && { body: Readable.toWeb(req), duplex: 'half' }),
    })
    const response = await musicRequest(db, request, !read && currentSession(req))
    res.status(response.status).set(Object.fromEntries(response.headers))
    if (!response.body) return res.end()
    try {
      await pipeline(Readable.fromWeb(response.body), res)
    } catch (error) {
      if (error.code !== 'ERR_STREAM_PREMATURE_CLOSE') throw error
    }
  }
}
