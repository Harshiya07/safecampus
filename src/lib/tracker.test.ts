import { describe, expect, it } from 'vitest'
import { summarize } from './tracker'
import type { Alert, Checkin, Device } from '@/types'

const dev = (id: string, building: string): Device => ({
  id,
  name: id,
  roll: '1',
  building,
  demo: false,
  last_seen: ''
})
const chk = (device_id: string, status: Checkin['status']): Checkin => ({
  id: 1,
  alert_id: 1,
  device_id,
  status,
  note: null,
  lat: null,
  lng: null,
  accuracy: null,
  handled: false,
  has_photo: false,
  updated_at: ''
})
const alert = (zone: string): Alert => ({ id: 1, title: 't', message: 'm', severity: 'critical', zone, created_at: '' })

const devices = [
  dev('a', 'Boys Hostels'),
  dev('b', 'Boys Hostels'),
  dev('c', 'Girls Hostels'),
  dev('d', 'Central Library')
]

describe('summarize', () => {
  it('counts safe / help / pending for a campus-wide alert', () => {
    const s = summarize(alert('All campus'), devices, [chk('a', 'safe'), chk('c', 'help')])
    expect([s.total, s.safe, s.help, s.pending]).toEqual([4, 1, 1, 2])
    expect(s.responseRate).toBe(50)
  })

  it('limits scope to the targeted building, but keeps outsiders who answered', () => {
    const s = summarize(alert('Boys Hostels'), devices, [chk('a', 'safe'), chk('d', 'help')])
    expect(s.people.map((p) => p.id).sort()).toEqual(['a', 'b', 'd'])
    expect(s.pending).toBe(1)
  })

  it('groups by building and drops empty buildings', () => {
    const s = summarize(alert('All campus'), devices, [chk('a', 'safe'), chk('b', 'help')])
    const boys = s.buildings.find((b) => b.name === 'Boys Hostels')!
    expect(boys).toMatchObject({ total: 2, safe: 1, help: 1, pending: 0 })
    expect(s.buildings.some((b) => b.name === 'Sports Complex')).toBe(false)
  })

  it('treats an SOS the same as a help request', () => {
    expect(summarize(alert('All campus'), devices, [chk('a', 'sos')]).help).toBe(1)
  })

  it('shows a handled help request as handled until the student says they are safe', () => {
    const c = { ...chk('a', 'help'), handled: true }
    const s = summarize(alert('All campus'), devices, [c])
    expect([s.help, s.handled, s.pending]).toEqual([0, 1, 3])
    expect(s.people.find((p) => p.id === 'a')!.state).toBe('handled')
    expect(summarize(alert('All campus'), devices, [{ ...c, status: 'safe' }]).safe).toBe(1)
  })

  it('handles an empty roster', () => {
    expect(summarize(null, [], []).responseRate).toBe(0)
  })
})
