import { route } from './_lib/http.js'
import { sql, storageMode } from './_lib/db.js'
import { pushEnabled } from './_lib/push.js'

export default route({
  GET: async () => {
    await sql('SELECT 1')
    return {
      ok: true,
      storage: storageMode(),
      push: pushEnabled(),
      // Set by Vercel on Git deployments; lets CI confirm which commit is live
      commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
      time: new Date().toISOString()
    }
  }
})
