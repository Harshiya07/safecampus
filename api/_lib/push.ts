import * as webpush from 'web-push'
import { sql } from './db.js'

export const pushEnabled = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)

let configured = false
function configure() {
  if (configured) return
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:admin@example.com',
    process.env.VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  )
  configured = true
}

/** Sends a push to every subscribed device (optionally only one building). Returns delivered count. */
export async function broadcast(
  payload: { title: string; body: string; severity: string; alertId: number },
  zone: string
): Promise<number> {
  if (!pushEnabled()) return 0
  configure()
  const subs = await sql<{ endpoint: string; sub: webpush.PushSubscription }>(
    zone === 'All campus'
      ? `SELECT p.endpoint, p.sub FROM push_subs p`
      : `SELECT p.endpoint, p.sub FROM push_subs p JOIN devices d ON d.id = p.device_id WHERE d.building = $1`,
    zone === 'All campus' ? [] : [zone]
  )
  const results = await Promise.allSettled(
    subs.map((s) =>
      webpush.sendNotification(typeof s.sub === 'string' ? JSON.parse(s.sub) : s.sub, JSON.stringify(payload), {
        TTL: 3600,
        urgency: payload.severity === 'critical' ? 'high' : 'normal'
      })
    )
  )
  // Clean up subscriptions the browser has revoked
  const dead = results
    .map((r, i) =>
      r.status === 'rejected' && [404, 410].includes((r.reason as { statusCode?: number })?.statusCode ?? 0)
        ? subs[i].endpoint
        : null
    )
    .filter(Boolean)
  if (dead.length) await sql(`DELETE FROM push_subs WHERE endpoint = ANY($1)`, [dead])
  return results.filter((r) => r.status === 'fulfilled').length
}
