/** Wrappers around device capabilities. Each one degrades gracefully instead of throwing. */
import { api } from './api'

export interface Position {
  lat: number
  lng: number
  accuracy: number
}

export function getPosition(timeout = 8000): Promise<Position | null> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(null)
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout, maximumAge: 30_000 }
    )
  })
}

/** Downscale + JPEG-compress a camera photo to ~100 KB before upload. */
export async function compressImage(file: File, max = 900, quality = 0.62): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    await new Promise((ok, fail) => {
      img.onload = ok
      img.onerror = fail
      img.src = url
    })
    const scale = Math.min(1, max / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', quality)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export type PushState = 'unsupported' | 'default' | 'denied' | 'granted' | 'subscribed'

export function currentPushState(): PushState {
  if (!('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'granted' && localStorage.getItem('sc_push') === '1') return 'subscribed'
  return Notification.permission as PushState
}

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

async function swRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  if (!('serviceWorker' in navigator)) return undefined
  return navigator.serviceWorker.getRegistration()
}

/**
 * Asks for notification permission and, when the server has VAPID keys and a service worker
 * is running, subscribes to Web Push so alerts arrive even when the app is closed.
 */
export async function enablePush(deviceId: string): Promise<PushState> {
  if (!('Notification' in window)) return 'unsupported'
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return perm as PushState
  try {
    const cfg = await api<{ enabled: boolean; publicKey: string | null }>('/api/push')
    const reg = await swRegistration()
    if (!cfg.enabled || !cfg.publicKey || !reg || !('pushManager' in reg)) return 'granted'
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(cfg.publicKey) }))
    await api('/api/push', { method: 'POST', body: { deviceId, subscription: sub.toJSON() } })
    localStorage.setItem('sc_push', '1')
    return 'subscribed'
  } catch {
    return 'granted'
  }
}

/** In-app fallback: show a system notification for an alert we just saw while polling. */
export async function showLocalNotification(title: string, body: string, tag: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const reg = await swRegistration()
  const opts = { body, tag, icon: '/icon-192.png', badge: '/icon-192.png' }
  if (reg) await reg.showNotification(title, opts)
  else new Notification(title, opts)
}
