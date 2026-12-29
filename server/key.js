import { pbkdf2, pbkdf2Sync, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(pbkdf2)
export const defaultKey = {
  salt: '30c1fb911b36369696e8032f90b95c23',
  iterations: 600000,
  hash: '94a93eb2da977bb28eb4f496dbe0615f92e14f4eb772b527b52f3c05d4380471',
}

export function keyVerifier(override) {
  const { salt, iterations, hash } = defaultKey
  if (override !== undefined && !/^\d{6}$/.test(override)) {
    throw new Error('ADMIN_KEY phải có 6 chữ số.')
  }
  const expected = override
    ? pbkdf2Sync(override, salt, iterations, 32, 'sha256')
    : Buffer.from(hash, 'hex')
  return async key => {
    if (typeof key !== 'string' || !/^\d{6}$/.test(key)) return false
    const input = await derive(key, salt, iterations, 32, 'sha256')
    return timingSafeEqual(input, expected)
  }
}
