/**
 * Bridge to the Android app's native "Safety" plugin (android/app/src/main/java/.../SafetyPlugin.java).
 * The plugin runs a foreground service that keeps watching for alerts while the app is closed,
 * shows the full-screen red alarm over the lock screen, reminds every 45 s and auto-shares
 * location while the student hasn't answered.
 */
import { Capacitor, registerPlugin } from '@capacitor/core'

export const isNative = Capacitor.isNativePlatform()

/** Public URL of the deployed site: the API base inside the app, and where Google sign-in opens. */
export const PUBLIC_ORIGIN: string = import.meta.env.VITE_API_BASE || window.location.origin

export interface ProtectionStatus {
  running: boolean
  location: boolean
  notifications: boolean
  fullScreen: boolean
}

interface SafetyPlugin {
  start(opts: { apiBase: string; token: string; deviceId: string }): Promise<ProtectionStatus>
  stop(): Promise<void>
  status(): Promise<ProtectionStatus>
  openFullScreenSettings(): Promise<void>
  openAppSettings(): Promise<void>
}

export const Safety = registerPlugin<SafetyPlugin>('Safety')
