import type { VercelRequest, VercelResponse } from '@vercel/node'

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message)
  }
}

type Handler = (req: VercelRequest, res: VercelResponse) => Promise<unknown>

/** Routes by HTTP method, adds CORS (so a native wrapper can call the API) and uniform errors. */
export function route(handlers: Partial<Record<'GET' | 'POST' | 'PATCH' | 'DELETE', Handler>>) {
  return async (req: VercelRequest, res: VercelResponse) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-admin-key')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
    if (req.method === 'OPTIONS') return res.status(204).send('')

    const handler = handlers[req.method as keyof typeof handlers]
    if (!handler) return res.status(405).json({ error: 'Method not allowed' })
    try {
      const data = await handler(req, res)
      if (!res.headersSent) res.status(200).json(data === undefined ? { ok: true } : data)
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500
      if (status === 500) console.error(e)
      res.status(status).json({ error: e instanceof Error ? e.message : 'Server error' })
    }
  }
}

export function requireAdmin(req: VercelRequest) {
  const expected = process.env.ADMIN_PASSCODE || 'safecampus-demo'
  if (req.headers['x-admin-key'] !== expected) throw new HttpError(401, 'Invalid admin passcode')
}

export function body<T>(req: VercelRequest): Partial<T> {
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body)
    } catch {
      return {}
    }
  }
  return (req.body ?? {}) as Partial<T>
}

export function str(v: unknown, field: string, max = 500): string {
  if (typeof v !== 'string' || !v.trim()) throw new HttpError(400, `${field} is required`)
  return v.trim().slice(0, max)
}

export function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

export function int(v: unknown): number | null {
  const n = Number(v)
  return Number.isInteger(n) && n > 0 ? n : null
}
