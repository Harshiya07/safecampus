import type { VercelRequest } from '@vercel/node'
import { route, requireAdmin, body, str, HttpError } from './_lib/http.js'
import { sql } from './_lib/db.js'
import { BUILDINGS } from '../shared/campus.js'

const BUILDING_NAMES = BUILDINGS.map((b) => b.name)

export default route({
  /** Register (or update) a student's device profile. `?seed=1` loads demo students (admin). */
  POST: async (req) => {
    if (req.query.seed) return seedDemo(req)
    const b = body<{ id: string; name: string; roll: string; building: string }>(req)
    const id = str(b.id, 'id', 64)
    const building = str(b.building, 'building', 64)
    if (!BUILDING_NAMES.includes(building)) throw new HttpError(400, 'Unknown building')
    const [row] = await sql(
      `INSERT INTO devices (id, name, roll, building) VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, roll = EXCLUDED.roll,
         building = EXCLUDED.building, last_seen = now()
       RETURNING id, name, roll, building`,
      [id, str(b.name, 'name', 80), str(b.roll, 'roll', 20), building]
    )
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
  const devices = Array.from({ length: 48 }, (_, i) => ({
    id: `demo-${stamp}-${i}`,
    name: `${pick(FIRST)} ${pick(LAST)}`,
    roll: `1023${String(10000 + Math.floor(Math.random() * 89999))}`,
    building: pick(BUILDINGS).name,
    demo: true
  }))
  await sql(
    `INSERT INTO devices (id, name, roll, building, demo)
     SELECT id, name, roll, building, demo FROM json_to_recordset($1::json)
       AS x(id TEXT, name TEXT, roll TEXT, building TEXT, demo BOOLEAN)`,
    [JSON.stringify(devices)]
  )

  // If an alert is live, make ~70% of demo students respond so the tracker has something to show
  const [alert] = await sql<{ id: number }>(
    `SELECT id FROM alerts WHERE status = 'active' ORDER BY created_at DESC LIMIT 1`
  )
  let responses = 0
  if (alert) {
    const checkins = devices
      .filter(() => Math.random() < 0.7)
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
