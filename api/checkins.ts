import { route, requireAdmin, body, str, num, int, HttpError } from './_lib/http.js'
import { sql } from './_lib/db.js'

type CheckinBody = {
  deviceId: string
  alertId: number | null
  status: 'safe' | 'help' | 'sos'
  note: string
  lat: number
  lng: number
  accuracy: number
  photo: string
}

const PUBLIC_COLS = `id, alert_id, device_id, status, note, lat, lng, accuracy, handled,
  (photo IS NOT NULL) AS has_photo, created_at, updated_at`

export default route({
  POST: async (req) => {
    const b = body<CheckinBody>(req)
    const deviceId = str(b.deviceId, 'deviceId', 64)
    const status = b.status
    if (!['safe', 'help', 'sos'].includes(status as string)) throw new HttpError(400, 'Invalid status')

    const [device] = await sql(`UPDATE devices SET last_seen = now() WHERE id = $1 RETURNING id`, [deviceId])
    if (!device) throw new HttpError(404, 'Device not registered')

    const note = typeof b.note === 'string' ? b.note.trim().slice(0, 300) || null : null
    let photo: string | null = null
    if (typeof b.photo === 'string' && b.photo) {
      if (!b.photo.startsWith('data:image/') || b.photo.length > 450_000) throw new HttpError(413, 'Photo too large')
      photo = b.photo
    }
    const loc = [num(b.lat), num(b.lng), num(b.accuracy)]

    // SOS is independent of any alert: always a new row
    if (status === 'sos') {
      const [row] = await sql(
        `INSERT INTO checkins (alert_id, device_id, status, note, lat, lng, accuracy, photo)
         VALUES (NULL, $1, 'sos', $2, $3, $4, $5, $6) RETURNING ${PUBLIC_COLS}`,
        [deviceId, note, ...loc, photo]
      )
      return row
    }

    const alertId = int(b.alertId)
    if (!alertId) throw new HttpError(400, 'alertId is required')
    const [alert] = await sql(`SELECT id FROM alerts WHERE id = $1 AND status = 'active'`, [alertId])
    if (!alert) throw new HttpError(409, 'This alert is no longer active')

    // One check-in per student per alert; changing your answer updates it
    const [row] = await sql(
      `INSERT INTO checkins (alert_id, device_id, status, note, lat, lng, accuracy, photo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (alert_id, device_id) WHERE alert_id IS NOT NULL DO UPDATE SET
         status = EXCLUDED.status, note = EXCLUDED.note,
         lat = COALESCE(EXCLUDED.lat, checkins.lat), lng = COALESCE(EXCLUDED.lng, checkins.lng),
         accuracy = COALESCE(EXCLUDED.accuracy, checkins.accuracy),
         photo = COALESCE(EXCLUDED.photo, checkins.photo),
         handled = FALSE, updated_at = now()
       RETURNING ${PUBLIC_COLS}`,
      [alertId, deviceId, status, note, ...loc, photo]
    )
    return row
  },

  GET: async (req) => {
    // Admin: fetch one photo
    if (req.query.photo) {
      requireAdmin(req)
      const [row] = await sql(`SELECT photo FROM checkins WHERE id = $1`, [int(req.query.id)])
      if (!row?.photo) throw new HttpError(404, 'No photo')
      return row
    }
    // Student: my latest check-in for an alert
    const deviceId = str(req.query.deviceId, 'deviceId', 64)
    const alertId = int(req.query.alertId)
    const [row] = await sql(`SELECT ${PUBLIC_COLS} FROM checkins WHERE device_id = $1 AND alert_id = $2`, [
      deviceId,
      alertId
    ])
    return row ?? null
  },

  /** Admin marks a help request / SOS as handled. */
  PATCH: async (req) => {
    requireAdmin(req)
    const [row] = await sql(
      `UPDATE checkins SET handled = TRUE, updated_at = now() WHERE id = $1 RETURNING ${PUBLIC_COLS}`,
      [int(req.query.id)]
    )
    if (!row) throw new HttpError(404, 'Not found')
    return row
  }
})
