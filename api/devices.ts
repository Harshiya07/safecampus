import type { VercelRequest } from '@vercel/node'
import { route, requireAdmin, body, str, HttpError } from './_lib/http.js'
import { sql } from './_lib/db.js'
import { requireUser } from './_lib/auth.js'
import { BUILDINGS } from '../shared/campus.js'

const BUILDING_NAMES = BUILDINGS.map((b) => b.name)

export default route({
  /** Register (or update) this phone for the signed-in Thapar user. `?seed=1` loads demo students (admin). */
  POST: async (req) => {
    if (req.query.seed) return seedDemo(req)
    const user = requireUser(req)
    const b = body<{ id: string; name: string; roll: string; building: string; role: string }>(req)
    const id = str(b.id, 'id', 64)
    const building = str(b.building, 'building', 64)
    if (!BUILDING_NAMES.includes(building)) throw new HttpError(400, 'Unknown building')
    const role = b.role === 'faculty' ? 'faculty' : 'student'
    const roll = role === 'faculty' ? (b.roll?.trim() || 'Faculty').slice(0, 20) : str(b.roll, 'roll', 20)
    const [row] = await sql(
      `INSERT INTO devices (id, name, roll, building, email, role) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, roll = EXCLUDED.roll,
         building = EXCLUDED.building, email = EXCLUDED.email, role = EXCLUDED.role, last_seen = now()
       WHERE devices.email IS NULL OR devices.email = EXCLUDED.email
       RETURNING id, name, roll, building, email, role`,
      [id, str(b.name || user.name, 'name', 80), roll, building, user.email, role]
    )
    if (!row) throw new HttpError(409, 'This device is registered to another account')
    return row
  },

  /** `?demo=1` removes all demo students; `?id=…` removes one student. Both also remove their check-ins (admin). */
  DELETE: async (req) => {
    requireAdmin(req)
    if (req.query.demo) {
      await sql(`DELETE FROM devices WHERE demo = TRUE`)
      return { ok: true }
    }
    const id = str(req.query.id, 'id', 64)
    const rows = await sql(`DELETE FROM devices WHERE id = $1 RETURNING id`, [id])
    if (!rows.length) throw new HttpError(404, 'Not found')
    return { deleted: id }
  }
})

const FIRST = [
  'Aarav',
  'Ishita',
  'Kabir',
  'Ananya',
  'Vihaan',
  'Meher',
  'Arjun',
  'Saanvi',
  'Reyansh',
  'Tara',
  'Dev',
  'Kavya',
  'Rohan',
  'Nisha',
  'Aditya',
  'Simran',
  'Yash',
  'Riya',
  'Karan',
  'Pooja',
  'Manav',
  'Jasleen'
]
const LAST = [
  'Sharma',
  'Gill',
  'Verma',
  'Kaur',
  'Mehta',
  'Bansal',
  'Sethi',
  'Arora',
  'Malhotra',
  'Sandhu',
  'Joshi',
  'Grewal'
]
const HELP_NOTES = [
  'Stuck on 3rd floor, stairwell smoky',
  'Twisted ankle near the gate',
  'Friend having a panic attack',
  'Lift stopped between floors',
  'Can’t find my roommate'
]

const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)]
const jitter = () => (Math.random() - 0.5) * 0.0016

async function seedDemo(req: VercelRequest) {
  requireAdmin(req)
  const stamp = Date.now().toString(36)
  const [alert] = await sql<{ id: number }>(
    `SELECT id FROM alerts WHERE status = 'active' ORDER BY created_at DESC LIMIT 1`
  )
  const devices = Array.from({ length: 48 }, (_, i) => {
    const building = pick(BUILDINGS)
    const answers = !!alert && Math.random() < 0.7
    // About half of those who don't answer have been auto-located by their phone
    const located = !!alert && !answers && Math.random() < 0.6
    return {
      id: `demo-${stamp}-${i}`,
      name: `${pick(FIRST)} ${pick(LAST)}`,
      roll: `1023${String(10000 + Math.floor(Math.random() * 89999))}`,
      building: building.name,
      demo: true,
      answers,
      loc_lat: located ? building.lat + jitter() : null,
      loc_lng: located ? building.lng + jitter() : null,
      loc_acc: located ? 10 + Math.random() * 40 : null,
      loc_at: located ? new Date().toISOString() : null
    }
  })
  await sql(
    `INSERT INTO devices (id, name, roll, building, demo, loc_lat, loc_lng, loc_acc, loc_at)
     SELECT id, name, roll, building, demo, loc_lat, loc_lng, loc_acc, loc_at FROM json_to_recordset($1::json)
       AS x(id TEXT, name TEXT, roll TEXT, building TEXT, demo BOOLEAN,
            loc_lat FLOAT8, loc_lng FLOAT8, loc_acc FLOAT8, loc_at TIMESTAMPTZ)`,
    [JSON.stringify(devices)]
  )

  // If an alert is live, ~70% of demo students respond so the tracker has something to show
  let responses = 0
  if (alert) {
    const checkins = devices
      .filter((d) => d.answers)
      .map((d) => {
        const b = BUILDINGS.find((x) => x.name === d.building)!
        const help = Math.random() < 0.12
        return {
          alert_id: alert.id,
          device_id: d.id,
          status: help ? 'help' : 'safe',
          note: help ? pick(HELP_NOTES) : null,
          lat: b.lat + jitter(),
          lng: b.lng + jitter(),
          accuracy: 8 + Math.random() * 30
        }
      })
    responses = checkins.length
    await sql(
      `INSERT INTO checkins (alert_id, device_id, status, note, lat, lng, accuracy)
       SELECT * FROM json_to_recordset($1::json)
         AS x(alert_id INT, device_id TEXT, status TEXT, note TEXT, lat FLOAT8, lng FLOAT8, accuracy FLOAT8)`,
      [JSON.stringify(checkins)]
    )
  }
  return { added: devices.length, responses }
}
