import { route, requireAdmin, body, str, num, int, HttpError } from './_lib/http.js'
import { sql } from './_lib/db.js'
import { ownDevice, requireUser } from './_lib/auth.js'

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
    const user = requireUser(req)
    const b = body<CheckinBody>(req)
    const status = b.status
    if (!['safe', 'help', 'sos'].includes(status as string)) throw new HttpError(400, 'Invalid status')
    const { id: deviceId } = await ownDevice(user, str(b.deviceId, 'deviceId', 64))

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
      // During a live alert, SOS also marks this person as needing help in the roll call
      // (overriding an earlier "I'm safe"), so every count, list and map shows them red
      const [alertCheckin] = await sql(
        `INSERT INTO checkins (alert_id, device_id, status, note, lat, lng, accuracy)
         SELECT a.id, $1, 'help', $2, $3, $4, $5 FROM alerts a
         WHERE a.status = 'active' ORDER BY a.created_at DESC LIMIT 1
         ON CONFLICT (alert_id, device_id) WHERE alert_id IS NOT NULL DO UPDATE SET
           status = 'help', note = EXCLUDED.note,
           lat = COALESCE(EXCLUDED.lat, checkins.lat), lng = COALESCE(EXCLUDED.lng, checkins.lng),
           accuracy = COALESCE(EXCLUDED.accuracy, checkins.accuracy),
           handled = FALSE, confirmed_at = NULL, nudged_at = NULL, updated_at = now()
         RETURNING ${PUBLIC_COLS}`,
        [deviceId, note && note !== 'SOS button' ? `SOS · ${note}` : 'SOS', ...loc]
      )
      return { ...row, alertCheckin: alertCheckin ?? null }
    }

    // "I'm safe" also closes any help request / SOS that security has handled
    const confirmed =
      status === 'safe'
        ? await sql(
            `UPDATE checkins SET confirmed_at = now()
             WHERE device_id = $1 AND status IN ('help', 'sos') AND handled AND confirmed_at IS NULL
             RETURNING id`,
            [deviceId]
          )
        : []

    const alertId = int(b.alertId)
    if (!alertId && confirmed.length) return { confirmed: confirmed.length }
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
         handled = FALSE, confirmed_at = NULL, nudged_at = NULL, updated_at = now()
       RETURNING ${PUBLIC_COLS}`,
      [alertId, deviceId, status, note, ...loc, photo]
    )
    return row
  },

  /** Admin: fetch the photo attached to a check-in. (Students read their own check-in via /api/me.) */
  GET: async (req) => {
    requireAdmin(req)
    const [row] = await sql(`SELECT photo FROM checkins WHERE id = $1`, [int(req.query.id)])
    if (!row?.photo) throw new HttpError(404, 'No photo')
    return row
  },

  /**
   * Admin marks a help request / SOS as handled. Security has reached the person, so their
   * other open requests from the last day (an SOS and its roll-call entry) are handled too.
   */
  PATCH: async (req) => {
    requireAdmin(req)
    const [row] = await sql(
      `UPDATE checkins SET handled = TRUE, nudged_at = NULL, updated_at = now() WHERE id = $1 RETURNING ${PUBLIC_COLS}`,
      [int(req.query.id)]
    )
    if (!row) throw new HttpError(404, 'Not found')
    await sql(
      `UPDATE checkins SET handled = TRUE, nudged_at = NULL, updated_at = now()
       WHERE device_id = $1 AND id <> $2 AND NOT handled AND status IN ('help', 'sos')
         AND created_at > now() - interval '24 hours'`,
      [row.device_id, row.id]
    )
    return row
  }
})
