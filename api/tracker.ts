import { route, requireAdmin, int } from './_lib/http.js'
import { sql } from './_lib/db.js'

/** Everything the control room needs in one round trip. Summaries are computed on the client. */
export default route({
  GET: async (req) => {
    requireAdmin(req)
    const id = int(req.query.alertId)
    const [alert] = id
      ? await sql(`SELECT * FROM alerts WHERE id = $1`, [id])
      : await sql(`SELECT * FROM alerts WHERE status = 'active' ORDER BY created_at DESC LIMIT 1`)

    const [devices, checkins, sos] = await Promise.all([
      sql(`SELECT id, name, roll, building, demo, last_seen FROM devices ORDER BY name`),
      alert
        ? sql(
            `SELECT id, device_id, status, note, lat, lng, accuracy, handled,
                 (photo IS NOT NULL) AS has_photo, updated_at
               FROM checkins WHERE alert_id = $1`,
            [alert.id]
          )
        : Promise.resolve([]),
      sql(`SELECT c.id, c.device_id, c.note, c.lat, c.lng, c.accuracy, c.created_at,
             (c.photo IS NOT NULL) AS has_photo, d.name, d.roll, d.building
           FROM checkins c JOIN devices d ON d.id = c.device_id
           WHERE c.status = 'sos' AND c.handled = FALSE AND c.created_at > now() - interval '24 hours'
           ORDER BY c.created_at DESC`)
    ])
    return { alert: alert ?? null, devices, checkins, sos, serverTime: new Date().toISOString() }
  }
})
