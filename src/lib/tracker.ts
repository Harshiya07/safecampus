/** Pure accountability math for the control room — unit tested in tracker.test.ts */
import { ALL_CAMPUS, BUILDINGS } from '../../shared/campus'
import type { Alert, Checkin, Device } from '@/types'

/** handled = asked for help, security marked it handled, but they haven't said they're safe yet */
export type PersonStatus = 'safe' | 'help' | 'handled' | 'pending'

export interface Person extends Device {
  state: PersonStatus
  checkin: Checkin | null
}

export interface BuildingRow {
  name: string
  total: number
  safe: number
  help: number
  handled: number
  pending: number
}

export interface Summary {
  total: number
  safe: number
  help: number
  handled: number
  pending: number
  /** % of people in scope who have answered */
  responseRate: number
  buildings: BuildingRow[]
  people: Person[]
}

export function summarize(alert: Alert | null, devices: Device[], checkins: Checkin[]): Summary {
  const byDevice = new Map(checkins.map((c) => [c.device_id, c]))
  // In scope: everyone in the alert's zone, plus anyone outside it who still answered
  const inScope = devices.filter(
    (d) => !alert || alert.zone === ALL_CAMPUS || d.building === alert.zone || byDevice.has(d.id)
  )

  const people: Person[] = inScope.map((d) => {
    const c = byDevice.get(d.id) ?? null
    const state: PersonStatus = !c ? 'pending' : c.status === 'safe' ? 'safe' : c.handled ? 'handled' : 'help'
    return { ...d, state, checkin: c }
  })

  const count = (s: PersonStatus, list = people) => list.filter((p) => p.state === s).length
  const names = [...BUILDINGS.map((b) => b.name), ...new Set(people.map((p) => p.building))]
  const buildings = [...new Set(names)]
    .map((name) => {
      const list = people.filter((p) => p.building === name)
      return {
        name,
        total: list.length,
        safe: count('safe', list),
        help: count('help', list),
        handled: count('handled', list),
        pending: count('pending', list)
      }
    })
    .filter((b) => b.total > 0)

  const total = people.length
  const answered = total - count('pending')
  return {
    total,
    safe: count('safe'),
    help: count('help'),
    handled: count('handled'),
    pending: count('pending'),
    responseRate: total ? Math.round((answered / total) * 100) : 0,
    buildings,
    people
  }
}
