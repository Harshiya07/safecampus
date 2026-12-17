import { randomInt } from 'node:crypto'
import { route, body, str, HttpError } from './_lib/http.js'
import { sql } from './_lib/db.js'
import { allowedDomains, codesMatch, hashCode, isAllowedEmail, sendCodeEmail, signSession } from './_lib/auth.js'

const CODE_TTL_MIN = 10
const MAX_ATTEMPTS = 5
const MAX_SENDS_PER_HOUR = 5
const RESEND_AFTER_S = 30

function emailFrom(v: unknown) {
  const email = str(v, 'email', 120).toLowerCase()
  if (!/^[^\s@]+@[^\s@]+$/.test(email) || !isAllowedEmail(email)) {
    throw new HttpError(
      403,
      `Use your @${allowedDomains()[0]} email — SafeCampus is only for Thapar students and faculty.`
    )
  }
  return email
}

export default route({
  GET: async () => ({ domain: allowedDomains()[0] }),

  /**
   * Two steps on one endpoint:
   *   { email }        → emails a 6-digit code (rate-limited)
   *   { email, code }  → verifies it and returns a session
   */
  POST: async (req) => {
    const b = body<{ email: string; code: string; name: string }>(req)
    const email = emailFrom(b.email)

    if (!b.code) {
      const [prev] = await sql<{ fresh: boolean; sends: number; window_open: boolean }>(
        `SELECT created_at > now() - make_interval(secs => $2) AS fresh, sent_count AS sends,
           window_start > now() - interval '1 hour' AS window_open
         FROM otps WHERE email = $1`,
        [email, RESEND_AFTER_S]
      )
      if (prev?.fresh) throw new HttpError(429, `Please wait ${RESEND_AFTER_S} seconds before asking for another code.`)
      if (prev?.window_open && prev.sends >= MAX_SENDS_PER_HOUR) {
        throw new HttpError(429, 'Too many codes requested. Try again in an hour.')
      }
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
      await sql(
        `INSERT INTO otps (email, code_hash, expires_at) VALUES ($1, $2, now() + make_interval(mins => $3))
         ON CONFLICT (email) DO UPDATE SET code_hash = EXCLUDED.code_hash, attempts = 0,
           expires_at = EXCLUDED.expires_at, created_at = now(),
           sent_count = CASE WHEN otps.window_start > now() - interval '1 hour' THEN otps.sent_count + 1 ELSE 1 END,
           window_start = CASE WHEN otps.window_start > now() - interval '1 hour' THEN otps.window_start ELSE now() END`,
        [email, hashCode(email, code), CODE_TTL_MIN]
      )
      const sent = await sendCodeEmail(email, code)
      // Local development without Brevo keys: hand the code back so the flow can be tested
      return { sent: true, ...(sent.dev ? { devCode: code } : {}) }
    }

    const code = String(b.code).replace(/\D/g, '')
    const [row] = await sql<{ code_hash: string; attempts: number; expired: boolean }>(
      `UPDATE otps SET attempts = attempts + 1 WHERE email = $1
       RETURNING code_hash, attempts, expires_at < now() AS expired`,
      [email]
    )
    if (!row || row.expired) throw new HttpError(400, 'That code has expired. Ask for a new one.')
    if (row.attempts > MAX_ATTEMPTS) throw new HttpError(429, 'Too many wrong attempts. Ask for a new code.')
    if (!codesMatch(row.code_hash, hashCode(email, code))) throw new HttpError(400, 'That code isn’t right.')
    await sql(`DELETE FROM otps WHERE email = $1`, [email])

    const user = { email, name: (b.name?.trim() || email.split('@')[0]).slice(0, 80) }
    return { token: signSession(user), user }
  }
})
