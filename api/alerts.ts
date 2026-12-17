import { route, requireAdmin, body, str, int, HttpError } from './_lib/http.js'
import { sql } from './_lib/db.js'
import { broadcast } from './_lib/push.js'
import { ALL_CAMPUS, BUILDINGS } from '../shared/campus.js'

const ZONES = [ALL_CAMPUS, ...BUILDINGS.map((b) => b.name)]
const SEVERITIES = ['info', 'warning', 'critical']

export default route({
  GET: async (req) => {
    // Public: students poll the live alerts
    if (req.query.active) {
      return sql(`SELECT id, title, message, severity, zone, created_at FROM alerts
                  WHERE status = 'active' ORDER BY created_at DESC`)
    }
    // Admin: history with response counts
    requireAdmin(req)
    return sql(`
      SELECT a.*,
        COUNT(c.id) FILTER (WHERE c.status = 'safe')::int AS safe,
        COUNT(c.id) FILTER (WHERE c.status = 'help')::int AS help,
        COUNT(c.id)::int AS responses
      FROM alerts a LEFT JOIN checkins c ON c.alert_id = a.id
      GROUP BY a.id ORDER BY a.created_at DESC LIMIT 50`)
  },

  POST: async (req) => {
    requireAdmin(req)
    const b = body<{ title: string; message: string; severity: string; zone: string }>(req)
    const severity = str(b.severity, 'severity', 10)
    const zone = b.zone && ZONES.includes(b.zone) ? b.zone : ALL_CAMPUS
    if (!SEVERITIES.includes(severity)) throw new HttpError(400, 'Invalid severity')
    const [alert] = await sql<{ id: number; title: string; message: string }>(
      `INSERT INTO alerts (title, message, severity, zone) VALUES ($1, $2, $3, $4) RETURNING *`,
      [str(b.title, 'title', 80), str(b.message, 'message', 280), severity, zone]
    )
    const pushed = await broadcast({ title: alert.title, body: alert.message, severity, alertId: alert.id }, zone)
    return { alert, pushed }
  },

  /** Resolve ("all clear") an alert. */
  PATCH: async (req) => {
    requireAdmin(req)
    const id = int(req.query.id)
    if (!id) throw new HttpError(400, 'id is required')
    const [alert] = await sql<{ id: number; title: string; zone: string }>(
      `UPDATE alerts SET status = 'resolved', resolved_at = now()
       WHERE id = $1 AND status = 'active' RETURNING *`,
      [id]
    )
    if (!alert) throw new HttpError(404, 'No active alert with that id')
    const pushed = await broadcast(
      {
        title: `All clear: ${alert.title}`,
        body: 'The situation has been resolved. Thank you for checking in.',
        severity: 'info',
        alertId: id
      },
      alert.zone
    )
    return { alert, pushed }
  },

  /** Permanently delete an alert and its check-ins (cleanup of test alerts). */
  DELETE: async (req) => {
    requireAdmin(req)
    const id = int(req.query.id)
    if (!id) throw new HttpError(400, 'id is required')
    const rows = await sql(`DELETE FROM alerts WHERE id = $1 RETURNING id`, [id])
    if (!rows.length) throw new HttpError(404, 'Not found')
    return { deleted: id }
  }
})
