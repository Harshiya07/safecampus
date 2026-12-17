import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, adminKey } from '@/lib/api'
import { summarize } from '@/lib/tracker'
import type { TrackerData } from '@/types'

export const useAdmin = defineStore('admin', () => {
  const authed = ref(!!adminKey.get())
  const data = ref<TrackerData | null>(null)
  const error = ref<string | null>(null)
  const lastSync = ref<number | null>(null)

  const summary = computed(() =>
    data.value ? summarize(data.value.alert, data.value.devices, data.value.checkins) : null
  )

  async function login(passcode: string) {
    adminKey.set(passcode)
    try {
      await api('/api/alerts', { admin: true })
      authed.value = true
    } catch (e) {
      adminKey.clear()
      throw e
    }
  }

  function logout() {
    adminKey.clear()
    authed.value = false
    data.value = null
  }

  async function refresh() {
    try {
      data.value = await api<TrackerData>('/api/tracker', { admin: true })
      error.value = null
      lastSync.value = Date.now()
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Could not reach server'
    }
  }

  let timer: number | undefined
  function startPolling() {
    if (timer) return
    refresh()
    timer = window.setInterval(refresh, 4000)
  }
  function stopPolling() {
    clearInterval(timer)
    timer = undefined
  }

  return { authed, data, error, lastSync, summary, login, logout, refresh, startPolling, stopPolling }
})
