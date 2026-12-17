import { route, body, str, num } from './_lib/http.js'
import { sql } from './_lib/db.js'
import { ownDevice, requireUser } from './_lib/auth.js'
import { AWAITING_SAFE } from './_lib/push.js'
import { ALL_CAMPUS } from '../shared/campus.js'

type DeviceRow = { id: string; building: string }

async function activeAlertFor(d: DeviceRow) {
  const [alert] = await sql<{ id: number }>(
    `SELECT id, title, message, severity, zone, created_at FROM alerts
     WHERE status = 'active' AND (zone = $1 OR zone = $2) ORDER BY created_at DESC LIMIT 1`,
    [ALL_CAMPUS, d.building]
  )
  return alert ?? null
}

/**
 * The student app (and the Android background service) polls this:
 * the live alert that applies to me, and whether I have answered it.
 */
export default route({
  GET: async (req) => {
    const user = requireUser(req)
    const d = await ownDevice(user, str(req.query.deviceId, 'deviceId', 64))
    const alert = await activeAlertFor(d)
    const [checkin] = alert
      ? await sql(
          `SELECT id, alert_id, device_id, status, note, lat, lng, accuracy, handled,
             (photo IS NOT NULL) AS has_photo, updated_at
           FROM checkins WHERE alert_id = $1 AND device_id = $2`,
          [alert.id, d.id]
        )
      : []
    // Security reached me and marked my help request / SOS handled: they're waiting for "I'm safe"
    const [rescue] = await sql(
      `SELECT c.id, c.alert_id, c.status, c.updated_at FROM checkins c
       WHERE c.device_id = $1 AND ${AWAITING_SAFE}
       ORDER BY c.updated_at DESC LIMIT 1`,
      [d.id]
    )
    return { alert, checkin: checkin ?? null, rescue: rescue ?? null, user }
  },

  /**
   * Location ping. While signed in, the app shares the phone's location with campus
   * security (disclosed on the sign-in and home screens): every few minutes normally,
   * every 30 s during a live alert the student hasn't answered.
   */
  POST: async (req) => {
    const user = requireUser(req)
    const b = body<{ deviceId: string; lat: number; lng: number; accuracy: number }>(req)
    const d = await ownDevice(user, str(b.deviceId, 'deviceId', 64))
    const lat = num(b.lat)
    const lng = num(b.lng)
    if (lat === null || lng === null) return { stored: false }
    await sql(`UPDATE devices SET loc_lat = $2, loc_lng = $3, loc_acc = $4, loc_at = now() WHERE id = $1`, [
      d.id,
      lat,
      lng,
      num(b.accuracy)
    ])
    return { stored: true }
  }
})
