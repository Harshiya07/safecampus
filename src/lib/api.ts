/** Thin fetch wrapper. VITE_API_BASE lets the Android app point at the deployed API. */
import { session } from './session'

const BASE = import.meta.env.VITE_API_BASE ?? ''

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message)
  }
}

export const adminKey = {
  get: () => sessionStorage.getItem('sc_admin') ?? '',
  set: (k: string) => sessionStorage.setItem('sc_admin', k),
  clear: () => sessionStorage.removeItem('sc_admin')
}

export async function api<T>(
  path: string,
  opts: { method?: string; body?: unknown; admin?: boolean } = {}
): Promise<T> {
  const headers: Record<string, string> = {}
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  if (opts.admin) headers['x-admin-key'] = adminKey.get()
  const token = session.get()?.token
  if (token && !opts.admin) headers.Authorization = `Bearer ${token}`

  // A network failure throws a TypeError from fetch — callers treat that as "offline"
  const res = await fetch(BASE + path, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, data?.error ?? res.statusText)
  return data as T
}
