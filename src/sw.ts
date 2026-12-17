/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> }

cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST) // app shell works offline

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

/** Server-sent emergency alert → system notification, even when the app is closed. */
self.addEventListener('push', (event) => {
  const data = event.data?.json() ?? {}
  const critical = data.severity === 'critical'
  event.waitUntil(
    self.registration.showNotification(data.title ?? 'SafeCampus alert', {
      body: data.body ?? '',
      tag: `alert-${data.alertId ?? 'x'}`,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      requireInteraction: critical || data.reminder,
      // Reminders reuse the alert's tag but must buzz again
      // @ts-expect-error renotify is supported in Chromium but missing from the TS lib
      renotify: !!data.reminder,
      data: { url: '/' },
      // @ts-expect-error vibrate is supported on Android but missing from the TS lib
      vibrate: critical ? [300, 120, 300, 120, 300] : [150]
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const open = wins.find((w) => 'focus' in w)
      return open ? open.focus() : self.clients.openWindow('/')
    })
  )
})
