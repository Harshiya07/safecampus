import { route, requireAdmin, int } from './_lib/http.js'
import { sql } from './_lib/db.js'
import { AWAITING_SAFE, remindNonResponders, remindRescued } from './_lib/push.js'

/** Seconds between "Are you safe?" reminders to students who haven't answered. */
const REMIND_EVERY = 45

/** Everything the control room needs in one round trip. Summaries are computed on the client. */
export default route({
  GET: async (req) => {
    requireAdmin(req)
    const id = int(req.query.alertId)
    const [alert] = id
      ? await sql(`SELECT * FROM alerts WHERE id = $1`, [id])
      : await sql(`SELECT * FROM alerts WHERE status = 'active' ORDER BY created_at DESC LIMIT 1`)

    // While the control room is watching a live alert, remind non-responders every 45 s.
    // The conditional UPDATE makes this fire once per interval even with several dashboards open.
    if (alert?.status === 'active') {
      const [due] = await sql(
        `UPDATE alerts SET nudged_at = now()
         WHERE id = $1 AND status = 'active'
           AND created_at < now() - make_interval(secs => $2)
           AND (nudged_at IS NULL OR nudged_at < now() - make_interval(secs => $2))
         RETURNING id`,
        [alert.id, REMIND_EVERY - 3]
      )
      if (due) {
        alert.nudged_at = new Date().toISOString()
        await remindNonResponders(alert as { id: number; title: string; severity: string; zone: string })
      }
    }

    // People security has reached but who haven't tapped "I'm safe": remind each every 45 s
    // (the first one goes out on the next poll after "Handled")
    const rescued = await sql<{ device_id: string; alert_id: number | null }>(
      `UPDATE checkins c SET nudged_at = now()
       WHERE ${AWAITING_SAFE}
         AND (c.nudged_at IS NULL OR c.nudged_at < now() - make_interval(secs => $1))
       RETURNING c.device_id, c.alert_id`,
      [REMIND_EVERY - 3]
    )
    await remindRescued([...new Map(rescued.map((r) => [r.device_id, r])).values()])

    // Last known location, if the phone reported in the last 12 hours (the map shows its age)
    const since = new Date(Date.now() - 12 * 60 * 60_000).toISOString()
    const [devices, checkins, sos] = await Promise.all([
      sql(
        `SELECT id, name, roll, building, demo, last_seen, email, role,
           CASE WHEN loc_at >= $1 THEN loc_lat END AS loc_lat,
           CASE WHEN loc_at >= $1 THEN loc_lng END AS loc_lng,
           CASE WHEN loc_at >= $1 THEN loc_acc END AS loc_acc,
           CASE WHEN loc_at >= $1 THEN loc_at END AS loc_at
         FROM devices ORDER BY name`,
        [since]
      ),
      alert
        ? sql(
            `SELECT id, device_id, status, note, lat, lng, accuracy, handled,
                 (photo IS NOT NULL) AS has_photo, updated_at
               FROM checkins WHERE alert_id = $1`,
            [alert.id]
          )
        : Promise.resolve([]),
      sql(`SELECT c.id, c.device_id, c.note, c.lat, c.lng, c.accuracy, c.created_at, c.handled,
             (c.photo IS NOT NULL) AS has_photo, d.name, d.roll, d.building
           FROM checkins c JOIN devices d ON d.id = c.device_id
           WHERE c.status = 'sos' AND c.created_at > now() - interval '24 hours'
             AND (c.handled = FALSE OR c.confirmed_at IS NULL)
           ORDER BY c.created_at DESC`)
    ])
    return { alert: alert ?? null, devices, checkins, sos, serverTime: new Date().toISOString() }
  }
})
