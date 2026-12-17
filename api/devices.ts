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

/** Demo cohort size: with the presenter's own login that makes 48 on the map. */
const DEMO_SIZE = 47
/** How the demo cohort answers a live alert (the rest haven't replied yet). */
const MIX = { safe: 0.6, help: 0.06, handled: 0.06 }

const shuffle = <T>(a: T[]) => {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

async function seedDemo(req: VercelRequest) {
  requireAdmin(req)
  const stamp = Date.now().toString(36)
  const [alert] = await sql<{ id: number }>(
    `SELECT id FROM alerts WHERE status = 'active' ORDER BY created_at DESC LIMIT 1`
  )
  // Unique names, everyone placed near their hostel / block so the whole cohort shows on the map
  const names = shuffle(FIRST.flatMap((f) => LAST.map((l) => `${f} ${l}`))).slice(0, DEMO_SIZE)
  const plan = shuffle(
    names.map((_, i) => {
      const r = i / DEMO_SIZE
      return r < MIX.safe
        ? 'safe'
        : r < MIX.safe + MIX.help
          ? 'help'
          : r < MIX.safe + MIX.help + MIX.handled
            ? 'handled'
            : 'none'
    })
  )
  const devices = names.map((name, i) => {
    const building = pick(BUILDINGS.filter((b) => b.name !== 'Off campus'))
    return {
      id: `demo-${stamp}-${i}`,
      name,
      roll: `1023${String(10000 + Math.floor(Math.random() * 89999))}`,
      building: building.name,
      demo: true,
      plan: plan[i],
      loc_lat: building.lat + jitter(),
      loc_lng: building.lng + jitter(),
      loc_acc: 8 + Math.random() * 30,
      loc_at: new Date(Date.now() - Math.random() * 90_000).toISOString()
    }
  })
  await sql(
    `INSERT INTO devices (id, name, roll, building, demo, loc_lat, loc_lng, loc_acc, loc_at)
     SELECT id, name, roll, building, demo, loc_lat, loc_lng, loc_acc, loc_at FROM json_to_recordset($1::json)
       AS x(id TEXT, name TEXT, roll TEXT, building TEXT, demo BOOLEAN,
            loc_lat FLOAT8, loc_lng FLOAT8, loc_acc FLOAT8, loc_at TIMESTAMPTZ)`,
    [JSON.stringify(devices)]
  )

  // If an alert is live: most are safe, a few need help, a few have been reached by security
  let responses = 0
  if (alert) {
    const notes = shuffle(HELP_NOTES)
    const checkins = devices
      .filter((d) => d.plan !== 'none')
      .map((d, i) => {
        const help = d.plan !== 'safe'
        return {
          alert_id: alert.id,
          device_id: d.id,
          status: help ? 'help' : 'safe',
          note: help ? notes[i % notes.length] : null,
          lat: d.loc_lat,
          lng: d.loc_lng,
          accuracy: d.loc_acc,
          handled: d.plan === 'handled'
        }
      })
    responses = checkins.length
    await sql(
      `INSERT INTO checkins (alert_id, device_id, status, note, lat, lng, accuracy, handled)
       SELECT * FROM json_to_recordset($1::json)
         AS x(alert_id INT, device_id TEXT, status TEXT, note TEXT, lat FLOAT8, lng FLOAT8, accuracy FLOAT8,
              handled BOOLEAN)`,
      [JSON.stringify(checkins)]
    )
  }
  return { added: devices.length, responses }
}
