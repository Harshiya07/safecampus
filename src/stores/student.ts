import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, ApiError } from '@/lib/api'
import { getDeviceId, profileStore } from '@/lib/device'
import { flushOutbox, outbox, sendOrQueue } from '@/lib/queue'
import { currentPushState, enablePush, getPosition, showLocalNotification, type PushState } from '@/lib/device-features'
import { isNative, PUBLIC_ORIGIN, Safety, type ProtectionStatus } from '@/lib/native'
import { session, type Session, type SessionUser } from '@/lib/session'
import { ALL_CAMPUS } from '../../shared/campus'
import type { Alert, Checkin, Profile, Rescue } from '@/types'

const POLL_MS = 5000
/** Location is shared while signed in: this often normally… */
const CALM_PING_MS = 60_000
/** …and this often during a live alert I haven't answered. */
const PING_MS = 30_000
/** …and remind me ("Are you safe?") this often. */
const REMIND_MS = 45_000

export const useStudent = defineStore('student', () => {
  const deviceId = getDeviceId()
  const user = ref<SessionUser | null>(session.get()?.user ?? null)
  const profile = ref<Profile | null>(user.value ? profileStore.get() : null)
  const alerts = ref<Alert[]>([])
  const mine = ref<Record<number, Checkin>>({})
  const online = ref(navigator.onLine)
  const queued = ref(outbox.size())
  const lastSync = ref<number | null>(null)
  const push = ref<PushState>(currentPushState())
  const protection = ref<ProtectionStatus | null>(null)
  const lastSos = ref<{ at: number; queued: boolean } | null>(null)
  const sharingLocation = ref(false)
  const location = ref<'unknown' | 'granted' | 'prompt' | 'denied'>('unknown')
  const lastLocationAt = ref<number | null>(null)
  /** Security marked my help request / SOS handled and is waiting for me to say I'm safe */
  const rescue = ref<Rescue | null>(null)

  /** The alert that applies to me: campus-wide, or aimed at my building. */
  const current = computed(
    () => alerts.value.find((a) => a.zone === ALL_CAMPUS || a.zone === profile.value?.building) ?? null
  )
  const myCheckin = computed(() => (current.value ? (mine.value[current.value.id] ?? null) : null))

  function signIn(s: Session) {
    session.set(s)
    user.value = s.user
  }

  async function signOut() {
    if (isNative) await Safety.stop().catch(() => {})
    session.clear()
    profileStore.clear()
    user.value = null
    profile.value = null
    alerts.value = []
    mine.value = {}
    rescue.value = null
  }

  async function register(p: Profile) {
    await api('/api/devices', { method: 'POST', body: { id: deviceId, ...p } })
    profile.value = p
    profileStore.set(p)
    startProtection()
  }

  /** Android: hand the session to the native background service (alarm, reminders, auto-location). */
  async function startProtection() {
    const token = session.get()?.token
    if (!isNative || !token || !profile.value) return
    try {
      protection.value = await Safety.start({ apiBase: PUBLIC_ORIGIN, token, deviceId })
    } catch {
      protection.value = await Safety.status().catch(() => null)
    }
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
    if (!isNative) showLocalNotification(a.title, a.message, `alert-${a.id}`)
  }

  /**
   * Someone who hasn't answered may be hurt, trapped or away from their phone.
   * Until they answer: send their location every 30 s and remind them every 45 s.
   * (On Android the native service does this even when the app is closed.)
   */
  /** Sends my current location to campus security. Returns false if the phone wouldn't give one. */
  let lastPos: { lat: number; lng: number; accuracy: number; at: number } | null = null

  async function shareLocation(): Promise<boolean> {
    const pos = await getPosition()
    if (pos) lastPos = { ...pos, at: Date.now() }
    if (!pos) {
      location.value = await locationPermission()
      return false
    }
    location.value = 'granted'
    await api('/api/me', { method: 'POST', body: { deviceId, ...pos } })
    lastLocationAt.value = Date.now()
    return true
  }

  async function locationPermission(): Promise<'granted' | 'prompt' | 'denied'> {
    try {
      return (await navigator.permissions.query({ name: 'geolocation' })).state
    } catch {
      return 'prompt'
    }
  }

  let lastCalmPing = 0
  const lastPing: Record<number, number> = {}
  const lastRemind: Record<number, number> = {}
  async function watchNonResponse(a: Alert) {
    if (isNative || myCheckin.value) {
      sharingLocation.value = false
      return
    }
    const now = Date.now()
    lastRemind[a.id] ??= now // the alert notification itself counts as the first one
    if (now - lastRemind[a.id] >= REMIND_MS) {
      lastRemind[a.id] = now
      navigator.vibrate?.([300, 120, 300])
      showLocalNotification(
        `Are you safe? ${a.title}`,
        'You haven’t checked in yet. Tap to tell security you’re okay.',
        `alert-${a.id}`
      )
    }
    if (now - (lastPing[a.id] ?? 0) >= PING_MS) {
      lastPing[a.id] = now
      lastCalmPing = now
      sharingLocation.value = await shareLocation()
    }
  }

  /**
   * After security marks my request handled, keep asking every 45 s until I confirm
   * I'm safe. (On Android the native service does this, even when the app is closed.)
   */
  let lastRescueRemind = 0
  function watchRescue(r: Rescue | null) {
    rescue.value = r
    if (!r) {
      lastRescueRemind = 0
      return
    }
    if (isNative) return
    const now = Date.now()
    if (now - lastRescueRemind >= REMIND_MS) {
      lastRescueRemind = now
      navigator.vibrate?.([300, 120, 300])
      showLocalNotification(
        'Are you safe now?',
        'Security marked your request as handled. Tap “I’m safe” so they can close it.',
        `rescue-${r.id}`
      )
    }
  }

  /** "I'm safe" after security has reached me. Also answers the live alert, if there is one. */
  async function confirmSafe() {
    const r = rescue.value
    if (!r) return
    const alertId = r.alert_id ?? current.value?.id
    const res = await withRegistration(() =>
      api<Checkin | { confirmed: number }>('/api/checkins', {
        method: 'POST',
        body: {
          deviceId,
          status: 'safe',
          ...(alertId ? { alertId } : {}),
          ...(lastPos ? { lat: lastPos.lat, lng: lastPos.lng, accuracy: lastPos.accuracy } : {})
        }
      })
    )
    if (alertId && 'status' in res) mine.value[alertId] = res
    rescue.value = null
    lastRescueRemind = 0
  }

  async function refresh() {
    if (!user.value || !profile.value) return
    try {
      if (outbox.size()) {
        await withRegistration(flushOutbox)
        queued.value = outbox.size()
      }
      const me = await withRegistration(() =>
        api<{ alert: Alert | null; checkin: Checkin | null; rescue: Rescue | null }>(
          `/api/me?deviceId=${encodeURIComponent(deviceId)}`
        )
      )
      online.value = true
      lastSync.value = Date.now()
      alerts.value = me.alert ? [me.alert] : []
      watchRescue(me.rescue ?? null)
      if (me.alert) {
        if (me.checkin) mine.value[me.alert.id] = me.checkin
        notifyIfNew(me.alert)
        await watchNonResponse(me.alert)
      }
      // The Android service shares location itself; the web app does it while open
      if (!isNative && location.value !== 'denied' && Date.now() - lastCalmPing >= CALM_PING_MS) {
        lastCalmPing = Date.now()
        await shareLocation()
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return signOut()
      if (!(e instanceof ApiError)) online.value = false
    }
  }

  async function checkIn(status: 'safe' | 'help', extra: { note?: string; photo?: string } = {}) {
    const a = current.value
    if (!a) return
    const pos = await getPosition()
    const payload = { deviceId, alertId: a.id, status, ...extra, ...pos }
    const r = await withRegistration(() => sendOrQueue<Checkin>('/api/checkins', payload))
    sharingLocation.value = false
    if (status === 'safe') rescue.value = null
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

  /**
   * SOS must feel instant: send straight away with the location we already have
   * (shared every minute), and only wait briefly for GPS if we have nothing recent.
   */
  async function sos(note = 'SOS button') {
    navigator.vibrate?.(400)
    lastSos.value = { at: Date.now(), queued: false }
    const recent = lastPos && Date.now() - lastPos.at < 3 * 60_000 ? lastPos : null
    const pos = recent ?? (await getPosition(2500))
    const loc = pos ? { lat: pos.lat, lng: pos.lng, accuracy: pos.accuracy } : {}
    const r = await withRegistration(() =>
      sendOrQueue<Checkin & { alertCheckin?: Checkin | null }>('/api/checkins', {
        deviceId,
        alertId: null,
        status: 'sos',
        note,
        ...loc
      })
    )
    queued.value = outbox.size()
    lastSos.value = { at: Date.now(), queued: !r.sent }
    // During a live alert the SOS also counts as "I need help" (the server records it)
    const a = current.value
    if (a) {
      rescue.value = null
      mine.value[a.id] =
        r.sent && r.data.alertCheckin
          ? r.data.alertCheckin
          : {
              id: -1,
              alert_id: a.id,
              device_id: deviceId,
              status: 'help',
              note: 'SOS',
              lat: pos?.lat ?? null,
              lng: pos?.lng ?? null,
              accuracy: pos?.accuracy ?? null,
              handled: false,
              has_photo: false,
              updated_at: new Date().toISOString(),
              queued: !r.sent
            }
    }
    // Then refine with a fresh GPS fix in the background
    if (recent) shareLocation().catch(() => {})
  }

  async function turnOnAlerts() {
    push.value = await enablePush(deviceId)
  }

  let timer: number | undefined
  function start() {
    if (timer) return
    refresh()
    startProtection()
    timer = window.setInterval(refresh, POLL_MS)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', () => (online.value = false))
    document.addEventListener('visibilitychange', async () => {
      if (document.hidden) return
      refresh()
      if (isNative && profile.value) protection.value = await Safety.status().catch(() => null)
    })
  }

  return {
    deviceId,
    user,
    profile,
    alerts,
    current,
    myCheckin,
    online,
    queued,
    lastSync,
    push,
    protection,
    lastSos,
    sharingLocation,
    location,
    lastLocationAt,
    rescue,
    confirmSafe,
    shareLocation,
    signIn,
    signOut,
    register,
    startProtection,
    refresh,
    checkIn,
    sos,
    turnOnAlerts,
    start
  }
})
