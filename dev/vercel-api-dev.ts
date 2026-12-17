/**
 * Runs the Vercel serverless functions in /api inside the Vite dev server,
 * so `npm run dev` gives you the full app + API with no Vercel login.
 * Production uses Vercel's own runtime; this file is dev-only.
 */
import type { Plugin } from 'vite'
import type { IncomingMessage, ServerResponse } from 'node:http'

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : undefined)
      } catch {
        resolve(raw)
      }
    })
  })
}

export function vercelApiDev(): Plugin {
  return {
    name: 'vercel-api-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res: ServerResponse, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        const url = new URL(req.url, 'http://localhost')
        const name = url.pathname.slice(5).replace(/\/$/, '')
        if (!/^[a-z-]+$/.test(name)) return next()

        let mod: { default: (req: unknown, res: unknown) => unknown }
        try {
          mod = (await server.ssrLoadModule(`/api/${name}.ts`)) as typeof mod
        } catch {
          return next()
        }

        const vreq = Object.assign(req, {
          query: Object.fromEntries(url.searchParams),
          body: await readBody(req)
        })
        const vres = Object.assign(res, {
          status(code: number) {
            res.statusCode = code
            return vres
          },
          json(data: unknown) {
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify(data))
            return vres
          },
          send(data: string) {
            res.end(data)
            return vres
          }
        })
        try {
          await mod.default(vreq, vres)
        } catch (e) {
          console.error(e)
          res.statusCode = 500
          res.end(JSON.stringify({ error: String(e) }))
        }
      })
    }
  }
}
