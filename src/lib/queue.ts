/**
 * Offline outbox. A check-in that can't reach the server is saved to localStorage
 * and retried on the next sync — so "I'm safe" is never lost to a dead network.
 */
import { api, ApiError } from './api'
import { uid } from './device'

interface Item {
  id: string
  path: string
  body: unknown
  at: number
}
const KEY = 'sc_outbox'

export const outbox = {
  load(): Item[] {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? '[]')
    } catch {
      return []
    }
  },
  save(items: Item[]) {
    localStorage.setItem(KEY, JSON.stringify(items))
  },
  size(): number {
    return this.load().length
  }
}

export async function sendOrQueue<T>(path: string, body: unknown): Promise<{ sent: true; data: T } | { sent: false }> {
  try {
    return { sent: true, data: await api<T>(path, { method: 'POST', body }) }
  } catch (e) {
    if (e instanceof ApiError) throw e // server said no: don't retry blindly
    outbox.save([...outbox.load(), { id: uid(), path, body, at: Date.now() }])
    return { sent: false }
  }
}

/** Replays queued requests in order. Returns how many were delivered. */
export async function flushOutbox(): Promise<number> {
  const items = outbox.load()
  if (!items.length) return 0
  const rest: Item[] = []
  for (const item of items) {
    try {
      await api(item.path, { method: 'POST', body: item.body })
    } catch (e) {
      if (!(e instanceof ApiError)) rest.push(item) // still offline: keep it; server rejection: drop it
    }
  }
  outbox.save(rest)
  return items.length - rest.length
}
