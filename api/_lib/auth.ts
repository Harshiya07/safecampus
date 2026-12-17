/**
 * Sign-in is restricted to Thapar email addresses (students and faculty).
 * A 6-digit code is emailed (Gmail SMTP or Brevo); once verified we issue our own
 * HMAC-signed session token that the app sends as `Authorization: Bearer …`.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'
import type { VercelRequest } from '@vercel/node'
import { HttpError } from './http.js'
import { sql } from './db.js'

export interface User {
  email: string
  name: string
}

export const allowedDomains = () =>
  (process.env.ALLOWED_EMAIL_DOMAINS || 'thapar.edu')
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean)

export function isAllowedEmail(email: string) {
  return allowedDomains().includes(email.toLowerCase().split('@')[1] ?? '')
}

function secret() {
  const s = process.env.SESSION_SECRET
  if (s) return s
  if (process.env.VERCEL_ENV) throw new HttpError(500, 'SESSION_SECRET is not configured')
  return 'local-dev-only-secret'
}

const SESSION_DAYS = 60

export function signSession(user: User): string {
  const payload = Buffer.from(JSON.stringify({ ...user, exp: Date.now() + SESSION_DAYS * 864e5 })).toString('base64url')
  const sig = createHmac('sha256', secret()).update(payload).digest('base64url')
  return `${payload}.${sig}`
}

export function verifySession(token: string): User | null {
  const [payload, sig] = token.split('.')
  if (!payload || !sig) return null
  const expected = createHmac('sha256', secret()).update(payload).digest()
  const given = Buffer.from(sig, 'base64url')
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  try {
    const u = JSON.parse(Buffer.from(payload, 'base64url').toString()) as User & { exp: number }
    return u.exp > Date.now() && isAllowedEmail(u.email) ? { email: u.email, name: u.name } : null
  } catch {
    return null
  }
}

export function requireUser(req: VercelRequest): User {
  const h = req.headers.authorization
  const user = typeof h === 'string' && h.startsWith('Bearer ') ? verifySession(h.slice(7)) : null
  if (!user) throw new HttpError(401, 'Please sign in with your Thapar account')
  return user
}

/** The device must belong to the signed-in user. Also bumps last_seen. */
export async function ownDevice(user: User, deviceId: string) {
  const [d] = await sql<{ id: string; building: string }>(
    `UPDATE devices SET last_seen = now() WHERE id = $1 AND email = $2 RETURNING id, building`,
    [deviceId, user.email]
  )
  if (!d) throw new HttpError(404, 'Device not registered')
  return d
}

/** One-time codes are stored only as an HMAC, never in plain text. */
export function hashCode(email: string, code: string) {
  return createHmac('sha256', secret()).update(`${email}:${code}`).digest('base64url')
}

export function codesMatch(a: string, b: string) {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

function codeEmail(code: string) {
  return {
    subject: `${code} is your SafeCampus code`,
    text: `Your SafeCampus sign-in code is ${code}. It expires in 10 minutes. If you didn't ask for it, ignore this email.`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:420px;margin:auto;padding:28px;background:#0b0f14;color:#e8eef5;border-radius:16px">
        <p style="font:600 12px monospace;letter-spacing:.14em;color:#8a97a6;margin:0 0 18px">SAFECAMPUS · THAPAR</p>
        <p style="margin:0 0 8px">Your sign-in code</p>
        <p style="font:700 38px monospace;letter-spacing:.3em;margin:0 0 18px;color:#3ddc97">${code}</p>
        <p style="color:#8a97a6;font-size:13px;margin:0">Expires in 10 minutes. If you didn't ask for this, you can ignore it.</p></div>`
  }
}

/**
 * Sends the login code. Preferred: Google's SMTP server with an app password
 * (SMTP_USER / SMTP_PASS) — mail then really comes from a Google account, so
 * Thapar's Google-hosted inboxes accept it. Fallback: Brevo's transactional API.
 */
export async function sendCodeEmail(email: string, code: string) {
  const msg = codeEmail(code)
  const name = process.env.SMTP_FROM_NAME || process.env.BREVO_SENDER_NAME || 'SafeCampus'
  const smtpUser = process.env.SMTP_USER
  const smtpPass = process.env.SMTP_PASS?.replace(/\s+/g, '')
  if (smtpUser && smtpPass) {
    const { createTransport } = await import('nodemailer')
    const transport = createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT || 465),
      secure: true,
      auth: { user: smtpUser, pass: smtpPass }
    })
    try {
      await transport.sendMail({ from: { name, address: smtpUser }, to: email, ...msg })
    } catch (e) {
      console.error('SMTP send failed', e instanceof Error ? e.message : e)
      throw new HttpError(502, 'Could not send the email. Please try again in a minute.')
    }
    return { dev: false }
  }

  const key = process.env.BREVO_API_KEY
  const sender = process.env.BREVO_SENDER_EMAIL
  if (!key || !sender) {
    if (process.env.VERCEL_ENV) throw new HttpError(503, 'Email sign-in is not configured on this server')
    console.log(`[dev] login code for ${email}: ${code}`)
    return { dev: true }
  }
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name, email: sender },
      to: [{ email }],
      subject: msg.subject,
      textContent: msg.text,
      htmlContent: msg.html
    })
  })
  if (!res.ok) {
    console.error('Brevo send failed', res.status, await res.text().catch(() => ''))
    throw new HttpError(502, 'Could not send the email. Please try again in a minute.')
  }
  return { dev: false }
}
