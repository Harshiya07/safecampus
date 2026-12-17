import { route } from './_lib/http.js'
import { sql, storageMode } from './_lib/db.js'
import { pushEnabled } from './_lib/push.js'

export default route({
  GET: async () => {
    await sql('SELECT 1')
    return { ok: true, storage: storageMode(), push: pushEnabled(), time: new Date().toISOString() }
  }
})
