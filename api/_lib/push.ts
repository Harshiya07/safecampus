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

type Payload = { title: string; body: string; severity: string; alertId: number; reminder?: boolean }
type Sub = { endpoint: string; sub: webpush.PushSubscription }

/** Sends a push to every subscribed device (optionally only one building). Returns delivered count. */
export async function broadcast(payload: Payload, zone: string): Promise<number> {
  if (!pushEnabled()) return 0
  const subs = await sql<Sub>(
    `SELECT p.endpoint, p.sub FROM push_subs p JOIN devices d ON d.id = p.device_id
     WHERE $1 = 'All campus' OR d.building = $1`,
    [zone]
  )
  return deliver(subs, payload)
}

/**
 * "Are you safe?" reminder to everyone in the alert's zone who has not answered yet.
 * Called at most once every ~45 s per alert (see tracker.ts).
 */
export async function remindNonResponders(alert: { id: number; title: string; severity: string; zone: string }) {
  if (!pushEnabled()) return 0
  const subs = await sql<Sub>(
    `SELECT p.endpoint, p.sub FROM push_subs p JOIN devices d ON d.id = p.device_id
     WHERE ($2 = 'All campus' OR d.building = $2)
       AND NOT EXISTS (SELECT 1 FROM checkins c WHERE c.alert_id = $1 AND c.device_id = d.id)`,
    [alert.id, alert.zone]
  )
  return deliver(subs, {
    title: `Are you safe? ${alert.title}`,
    body: 'You haven’t checked in yet. Tap to tell security you’re okay — or that you need help.',
    severity: alert.severity,
    alertId: alert.id,
    reminder: true
  })
}

async function deliver(subs: Sub[], payload: Payload): Promise<number> {
  if (!subs.length) return 0
  configure()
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
