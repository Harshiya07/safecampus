import { describe, expect, it } from 'vitest'
import { codesMatch, hashCode, isAllowedEmail, signSession, verifySession } from './auth.js'

describe('Thapar-only auth', () => {
  it('only accepts thapar.edu addresses', () => {
    expect(isAllowedEmail('hjoshi_be22@thapar.edu')).toBe(true)
    expect(isAllowedEmail('HJoshi@Thapar.EDU')).toBe(true)
    expect(isAllowedEmail('someone@gmail.com')).toBe(false)
    expect(isAllowedEmail('x@thapar.edu.evil.com')).toBe(false)
  })

  it('round-trips a session and rejects tampering', () => {
    const token = signSession({ email: 'a@thapar.edu', name: 'A' })
    expect(verifySession(token)).toEqual({ email: 'a@thapar.edu', name: 'A' })
    const [payload, sig] = token.split('.')
    const forged = Buffer.from(JSON.stringify({ email: 'b@thapar.edu', name: 'B', exp: Date.now() + 1e9 })).toString(
      'base64url'
    )
    expect(verifySession(`${forged}.${sig}`)).toBeNull()
    expect(verifySession(`${payload}.x${sig.slice(1)}`)).toBeNull()
  })

  it('compares one-time codes by hash', () => {
    const h = hashCode('a@thapar.edu', '123456')
    expect(codesMatch(h, hashCode('a@thapar.edu', '123456'))).toBe(true)
    expect(codesMatch(h, hashCode('a@thapar.edu', '654321'))).toBe(false)
    expect(codesMatch(h, hashCode('b@thapar.edu', '123456'))).toBe(false)
  })
})
