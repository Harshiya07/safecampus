import type { Profile } from '@/types'

export function uid(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** A stable anonymous id for this browser / phone. */
export function getDeviceId(): string {
  let id = localStorage.getItem('sc_device')
  if (!id) {
    id = uid()
    localStorage.setItem('sc_device', id)
  }
  return id
}

export const profileStore = {
  get(): Profile | null {
    try {
      const p = JSON.parse(localStorage.getItem('sc_profile') ?? 'null')
      return p ? { role: 'student', ...p } : null
    } catch {
      return null
    }
  },
  set(p: Profile) {
    localStorage.setItem('sc_profile', JSON.stringify(p))
  },
  clear() {
    localStorage.removeItem('sc_profile')
  }
}
