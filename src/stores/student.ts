import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, ApiError } from '@/lib/api'
import { getDeviceId, profileStore } from '@/lib/device'
import { flushOutbox, outbox, sendOrQueue } from '@/lib/queue'
import { currentPushState, enablePush, getPosition, showLocalNotification, type PushState } from '@/lib/device-features'
import { ALL_CAMPUS } from '../../shared/campus'
import type { Alert, Checkin, Profile } from '@/types'

const POLL_MS = 5000

export const useStudent = defineStore('student', () => {
  const deviceId = getDeviceId()
  const profile = ref<Profile | null>(profileStore.get())
  const alerts = ref<Alert[]>([])
  const mine = ref<Record<number, Checkin>>({})
  const online = ref(navigator.onLine)
  const queued = ref(outbox.size())
  const lastSync = ref<number | null>(null)
  const push = ref<PushState>(currentPushState())
  const lastSos = ref<{ at: number; queued: boolean } | null>(null)

  /** The alert that applies to me: campus-wide, or aimed at my building. */
  const current = computed(
    () => alerts.value.find((a) => a.zone === ALL_CAMPUS || a.zone === profile.value?.building) ?? null
  )
  const myCheckin = computed(() => (current.value ? (mine.value[current.value.id] ?? null) : null))

  async function register(p: Profile) {
    await api('/api/devices', { method: 'POST', body: { id: deviceId, ...p } })
    profile.value = p
    profileStore.set(p)
  }

  /** Retries once after re-registering if the server has forgotten this device. */
  async function withRegistration<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn()
    } catch (e) {
      if (e instanceof ApiError && e.status === 404 && profile.value) {
        await register(profile.value)
        return fn()
      }
      throw e
    }
  }

  const seen = new Set<number>(JSON.parse(localStorage.getItem('sc_seen') ?? '[]'))
  function notifyIfNew(a: Alert) {
    if (seen.has(a.id)) return
    seen.add(a.id)
    localStorage.setItem('sc_seen', JSON.stringify([...seen].slice(-50)))
    navigator.vibrate?.([200, 100, 200])
    // Same tag as the push notification, so it replaces rather than duplicates
    showLocalNotification(a.title, a.message, `alert-${a.id}`)
  }

  async function refresh() {
    try {
      if (outbox.size()) {
        await withRegistration(flushOutbox)
        queued.value = outbox.size()
      }
      alerts.value = await api<Alert[]>('/api/alerts?active=1')
      online.value = true
      lastSync.value = Date.now()
      const a = current.value
      if (a) {
        notifyIfNew(a)
        const c = await api<Checkin | null>(`/api/checkins?deviceId=${encodeURIComponent(deviceId)}&alertId=${a.id}`)
        if (c) mine.value[a.id] = c
      }
    } catch (e) {
      if (!(e instanceof ApiError)) online.value = false
    }
  }

  async function checkIn(status: 'safe' | 'help', extra: { note?: string; photo?: string } = {}) {
    const a = current.value
    if (!a) return
    const pos = await getPosition()
    const payload = { deviceId, alertId: a.id, status, ...extra, ...pos }
    const r = await withRegistration(() => sendOrQueue<Checkin>('/api/checkins', payload))
    if (r.sent) {
      mine.value[a.id] = r.data
    } else {
      queued.value = outbox.size()
      mine.value[a.id] = {
        id: -1,
        alert_id: a.id,
        device_id: deviceId,
        status,
        note: extra.note ?? null,
        lat: pos?.lat ?? null,
        lng: pos?.lng ?? null,
        accuracy: pos?.accuracy ?? null,
        handled: false,
        has_photo: !!extra.photo,
        updated_at: new Date().toISOString(),
        queued: true
      }
    }
  }

  async function sos() {
    const pos = await getPosition()
    const r = await withRegistration(() =>
      sendOrQueue('/api/checkins', { deviceId, alertId: null, status: 'sos', note: 'SOS button', ...pos })
    )
    queued.value = outbox.size()
    lastSos.value = { at: Date.now(), queued: !r.sent }
    navigator.vibrate?.(400)
  }

  async function turnOnAlerts() {
    push.value = await enablePush(deviceId)
  }

  let timer: number | undefined
  function start() {
    if (timer) return
    refresh()
    timer = window.setInterval(refresh, POLL_MS)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', () => (online.value = false))
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refresh()
    })
  }

  return {
    deviceId,
    profile,
    alerts,
    current,
    myCheckin,
    online,
    queued,
    lastSync,
    push,
    lastSos,
    register,
    refresh,
    checkIn,
    sos,
    turnOnAlerts,
    start
  }
})
