import type { CheckinStatus, Severity } from '../shared/campus'

export interface Profile {
  name: string
  roll: string
  building: string
}

export interface Alert {
  id: number
  title: string
  message: string
  severity: Severity
  zone: string
  status?: 'active' | 'resolved'
  created_at: string
  resolved_at?: string | null
  safe?: number
  help?: number
  responses?: number
}

export interface Checkin {
  id: number
  alert_id: number | null
  device_id: string
  status: CheckinStatus
  note: string | null
  lat: number | null
  lng: number | null
  accuracy: number | null
  handled: boolean
  has_photo: boolean
  updated_at: string
  queued?: boolean
}

export interface Device {
  id: string
  name: string
  roll: string
  building: string
  demo: boolean
  last_seen: string
}

export interface SosItem {
  id: number
  device_id: string
  note: string | null
  lat: number | null
  lng: number | null
  accuracy: number | null
  created_at: string
  has_photo: boolean
  name: string
  roll: string
  building: string
}

export interface TrackerData {
  alert: Alert | null
  devices: Device[]
  checkins: Checkin[]
  sos: SosItem[]
  serverTime: string
}
