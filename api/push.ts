import { route, body, str, HttpError } from './_lib/http.js'
import { sql } from './_lib/db.js'
import { pushEnabled } from './_lib/push.js'
import { ownDevice, requireUser } from './_lib/auth.js'

export default route({
  GET: async () => ({ enabled: pushEnabled(), publicKey: process.env.VAPID_PUBLIC_KEY ?? null }),

  POST: async (req) => {
    if (!pushEnabled()) throw new HttpError(503, 'Push is not configured on this server')
    const user = requireUser(req)
    const b = body<{ deviceId: string; subscription: { endpoint: string } }>(req)
    const { id: deviceId } = await ownDevice(user, str(b.deviceId, 'deviceId', 64))
    const endpoint = str(b.subscription?.endpoint, 'subscription.endpoint', 1000)
    await sql(
      `INSERT INTO push_subs (endpoint, device_id, sub) VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (endpoint) DO UPDATE SET device_id = EXCLUDED.device_id, sub = EXCLUDED.sub`,
      [endpoint, deviceId, JSON.stringify(b.subscription)]
    )
    return { ok: true }
  }
})
