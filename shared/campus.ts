/**
 * Campus configuration — change this file to point SafeCampus at another campus.
 * Building coordinates are approximate and only used to place pins on the map.
 */
export const CAMPUS = {
  name: 'TIET Patiala',
  center: [30.3564, 76.3647] as [number, number],
  zoom: 16
}

export const ALL_CAMPUS = 'All campus'

export const BUILDINGS: { name: string; lat: number; lng: number }[] = [
  { name: 'Academic Block', lat: 30.3553, lng: 76.3661 },
  { name: 'Central Library', lat: 30.3561, lng: 76.364 },
  { name: 'Boys Hostels', lat: 30.3585, lng: 76.363 },
  { name: 'Girls Hostels', lat: 30.3545, lng: 76.3622 },
  { name: 'Sports Complex', lat: 30.3577, lng: 76.3672 },
  { name: 'Admin Block', lat: 30.3566, lng: 76.3656 },
  { name: 'Off campus', lat: 30.353, lng: 76.369 }
]

export type Severity = 'info' | 'warning' | 'critical'
export type CheckinStatus = 'safe' | 'help' | 'sos'
