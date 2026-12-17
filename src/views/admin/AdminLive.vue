<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import Icon from '@/components/Icon.vue'
import StatTile from '@/components/StatTile.vue'
import CampusMap, { type MapPoint } from '@/components/CampusMap.vue'
import { useAdmin } from '@/stores/admin'
import { useToast } from '@/stores/toast'
import { api } from '@/lib/api'
import { clock, elapsed, timeAgo } from '@/lib/format'
import { useNow } from '@/lib/useNow'
import type { PersonStatus } from '@/lib/tracker'
import { BUILDINGS, CAMPUS } from '../../../shared/campus'

const admin = useAdmin()
const toast = useToast()
const now = useNow(1000)
const focus = ref<string | number | null>(null)
const filter = ref<PersonStatus | 'all'>('all')
const search = ref('')
const photo = ref<string | null>(null)
const busy = ref(false)

onMounted(admin.startPolling)
onBeforeUnmount(admin.stopPolling)

const alert = computed(() => admin.data?.alert ?? null)
const live = computed(() => alert.value?.status === 'active')
const s = computed(() => admin.summary)

/** Help requests (for this alert) + SOS (any time), newest first, unhandled on top */
const queue = computed(() => {
  const help = (s.value?.people ?? [])
    .filter((p) => (p.state === 'help' || p.state === 'handled') && p.checkin)
    .map((p) => ({
      key: `c${p.checkin!.id}`,
      pin: `d${p.id}`,
      id: p.checkin!.id,
      kind: 'help' as const,
      name: p.name,
      roll: p.roll,
      building: p.building,
      note: p.checkin!.note,
      at: p.checkin!.updated_at,
      handled: p.checkin!.handled,
      hasPhoto: p.checkin!.has_photo,
      lat: p.checkin!.lat,
      lng: p.checkin!.lng
    }))
  const sos = (admin.data?.sos ?? []).map((x) => ({
    key: `s${x.id}`,
    pin: `d${x.device_id}`,
    id: x.id,
    kind: 'sos' as const,
    name: x.name,
    roll: x.roll,
    building: x.building,
    note: x.note,
    at: x.created_at,
    handled: x.handled,
    hasPhoto: x.has_photo,
    lat: x.lat,
    lng: x.lng
  }))
  // Someone who pressed SOS appears once, as the SOS (their roll-call entry says "SOS" too)
  const sosBy = new Set(sos.map((x) => x.pin))
  return [...sos, ...help.filter((h) => !sosBy.has(h.pin))].sort(
    (a, b) => Number(a.handled) - Number(b.handled) || +new Date(b.at) - +new Date(a.at)
  )
})

/** People who haven't answered but whose phone sent its location automatically */
const located = computed(() => (s.value?.people ?? []).filter((p) => p.state === 'pending' && p.loc_lat != null))

/**
 * One pin per person. Their check-in, SOS and automatic location updates can
 * each carry a GPS fix; the pin sits at the newest one and takes the most
 * urgent colour (SOS > help > handled-but-not-confirmed-safe > no reply > safe).
 */
const RANK = { sos: 5, help: 4, handled: 3, pending: 2, safe: 1, person: 0 } as const
type Tone = keyof typeof RANK

const points = computed<MapPoint[]>(() => {
  const byPerson = new Map<
    string,
    { name: string; lat: number; lng: number; at: number; tone: Tone; tags: Set<string> }
  >()
  const add = (
    id: string,
    name: string,
    lat: number | null | undefined,
    lng: number | null | undefined,
    at: string | null | undefined,
    tone: Tone,
    tag: string
  ) => {
    let pin = byPerson.get(id)
    if (!pin) byPerson.set(id, (pin = { name, lat: NaN, lng: NaN, at: -Infinity, tone, tags: new Set() }))
    if (RANK[tone] > RANK[pin.tone]) pin.tone = tone
    pin.tags.add(tag)
    const t = at ? +new Date(at) : 0
    if (lat != null && lng != null && t >= pin.at) Object.assign(pin, { lat, lng, at: t })
  }

  // Everyone registered is on the map; their status (below) decides the colour
  for (const d of admin.data?.devices ?? []) {
    add(d.id, d.name, d.loc_lat, d.loc_lng, d.loc_at, 'person', live.value ? 'not in this alert’s zone' : d.building)
  }
  for (const p of s.value?.people ?? []) {
    if (p.state === 'pending')
      add(
        p.id,
        p.name,
        p.loc_lat,
        p.loc_lng,
        p.loc_at,
        'pending',
        p.loc_lat != null ? 'no reply · auto-located' : 'no reply'
      )
    if (p.checkin)
      add(
        p.id,
        p.name,
        p.checkin.lat,
        p.checkin.lng,
        p.checkin.updated_at,
        p.state === 'safe' ? 'safe' : p.state,
        p.state === 'handled' ? 'handled · awaiting “I’m safe”' : p.state
      )
    // A person who answered still shares their location; use it if it's newer than the answer
    if (p.checkin && p.loc_lat != null)
      add(p.id, p.name, p.loc_lat, p.loc_lng, p.loc_at, p.state === 'safe' ? 'safe' : p.state, p.state)
  }
  for (const x of admin.data?.sos ?? [])
    add(
      x.device_id,
      x.name,
      x.lat,
      x.lng,
      x.created_at,
      x.handled ? 'handled' : 'sos',
      x.handled ? 'SOS handled · awaiting “I’m safe”' : 'SOS'
    )

  const home = new Map((admin.data?.devices ?? []).map((d) => [d.id, d.building]))
  return [...byPerson].map(([id, pin]) => {
    if (Number.isFinite(pin.lat))
      return {
        id: `d${id}`,
        lat: pin.lat,
        lng: pin.lng,
        tone: pin.tone,
        label: `${pin.name} · ${[...pin.tags].join(' · ')} · located ${timeAgo(new Date(pin.at).toISOString(), now.value)}`
      }
    // No location from this phone: show them at their hostel / block, marked as approximate
    const b = BUILDINGS.find((x) => x.name === home.get(id))
    const [jx, jy] = jitter(id)
    return {
      id: `d${id}`,
      lat: (b?.lat ?? CAMPUS.center[0]) + jx,
      lng: (b?.lng ?? CAMPUS.center[1]) + jy,
      tone: pin.tone,
      approx: true,
      label: `${pin.name} · ${[...pin.tags].join(' · ')} · no location, shown at ${home.get(id) ?? 'campus'}`
    }
  })
})

/** Stable small offset per person so approximate pins don't stack exactly */
function jitter(id: string): [number, number] {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0
  const a = ((h >>> 0) % 360) * (Math.PI / 180)
  const r = 0.00012 + ((h >>> 9) % 100) * 0.0000025
  return [Math.sin(a) * r, Math.cos(a) * r]
}

const legend = computed(() => {
  const c = { safe: 0, help: 0, handled: 0, pending: 0, person: 0, approx: 0 }
  for (const p of points.value) {
    c[p.tone === 'sos' ? 'help' : p.tone]++
    if (p.approx) c.approx++
  }
  return c
})

const ORDER = { help: 0, handled: 1, pending: 2, safe: 3 } as const

const people = computed(() => {
  const q = search.value.toLowerCase()
  return (s.value?.people ?? [])
    .filter((p) => filter.value === 'all' || p.state === filter.value)
    .filter((p) => !q || p.name.toLowerCase().includes(q) || p.roll.includes(q) || p.building.toLowerCase().includes(q))
    .sort((a, b) => ORDER[a.state] - ORDER[b.state])
})

async function handled(id: number) {
  await api(`/api/checkins?id=${id}`, { method: 'PATCH', admin: true })
  toast.ok('Marked as handled')
  admin.refresh()
}
async function viewPhoto(id: number) {
  photo.value = (await api<{ photo: string }>(`/api/checkins?id=${id}&photo=1`, { admin: true })).photo
}
async function resolve() {
  if (!alert.value || !confirm(`Send "All clear" for "${alert.value.title}"?`)) return
  busy.value = true
  try {
    const r = await api<{ pushed: number }>(`/api/alerts?id=${alert.value.id}`, { method: 'PATCH', admin: true })
    toast.ok(`All clear sent${r.pushed ? ` to ${r.pushed} devices` : ''}`)
    admin.refresh()
  } finally {
    busy.value = false
  }
}
async function seed() {
  busy.value = true
  try {
    const r = await api<{ added: number; responses: number }>('/api/devices?seed=1', { method: 'POST', admin: true })
    toast.ok(`Added ${r.added} demo students${r.responses ? `, ${r.responses} responded` : ''}`)
    admin.refresh()
  } finally {
    busy.value = false
  }
}
async function clearDemo() {
  if (!confirm('Remove all demo students and their check-ins?')) return
  await api('/api/devices?demo=1', { method: 'DELETE', admin: true })
  toast.ok('Demo data cleared')
  admin.refresh()
}
const pct = (n: number) => (s.value?.total ? (n / s.value.total) * 100 : 0)
</script>

<template>
  <div class="live stack">
    <p v-if="admin.error" class="chip chip--critical">{{ admin.error }}</p>

    <!-- Header -->
    <header
      v-if="alert"
      class="mirror pad head tinted"
      :class="[
        `head--${alert.severity}`,
        alert.severity === 'critical' ? 'tone-help' : alert.severity === 'warning' ? 'tone-warn' : 'tone-info'
      ]"
    >
      <div class="stack tight">
        <div class="row wrap">
          <span class="chip" :class="live ? `chip--${alert.severity} chip--live` : 'chip--muted'">{{
            live ? alert.severity : 'resolved'
          }}</span>
          <span class="mono muted small">{{ alert.zone }} · sent {{ clock(alert.created_at) }}</span>
          <span v-if="live && s?.pending" class="mono muted small"
            >· reminding {{ s.pending }} every 45 s{{
              alert.nudged_at ? ` (last ${timeAgo(alert.nudged_at, now)})` : ''
            }}</span
          >
        </div>
        <h1>{{ alert.title }}</h1>
        <p class="muted">{{ alert.message }}</p>
      </div>
      <div class="timer">
        <span class="eyebrow">{{ live ? 'Elapsed' : 'Duration' }}</span>
        <span class="clock mono">{{ elapsed(alert.created_at, live ? now : +new Date(alert.resolved_at!)) }}</span>
        <button v-if="live" class="btn btn--chrome btn--sm" :disabled="busy" @click="resolve">
          <Icon name="shield" size="16" /> All clear
        </button>
        <RouterLink v-else to="/admin/new" class="btn btn--sm">New alert</RouterLink>
      </div>
    </header>

    <section v-else-if="admin.data" class="mirror pad empty">
      <span class="eyebrow">No alert has been sent yet</span>
      <h1>Quiet night.</h1>
      <p class="muted">
        When you send an alert, every registered student gets a push notification and a one-tap check-in. This screen
        turns into a live roll call.
      </p>
      <RouterLink to="/admin/new" class="btn btn--chrome"><Icon name="siren" size="18" /> Send an alert</RouterLink>
    </section>

    <!-- Numbers -->
    <section v-if="s && alert" class="stats">
      <StatTile label="Safe" :value="s.safe" tone="safe" />
      <StatTile label="Need help" :value="s.help" tone="help" />
      <StatTile label="Handled" :value="s.handled" tone="handled" hint="reached · not confirmed safe" />
      <StatTile
        label="No response"
        :value="s.pending"
        tone="warn"
        :hint="located.length ? `${located.length} auto-located on map` : undefined"
      />
      <StatTile
        label="Accounted for"
        :value="`${s.responseRate}%`"
        tone="info"
        :hint="`${s.total - s.pending} of ${s.total} students`"
      />
    </section>
    <div
      v-if="s && alert && s.total"
      class="bar"
      role="img"
      :aria-label="`${s.safe} safe, ${s.help} need help, ${s.handled} handled, ${s.pending} no response`"
    >
      <i class="b-safe" :style="{ width: pct(s.safe) + '%' }" /><i
        class="b-help"
        :style="{ width: pct(s.help) + '%' }"
      /><i class="b-handled" :style="{ width: pct(s.handled) + '%' }" /><i
        class="b-pend"
        :style="{ width: pct(s.pending) + '%' }"
      />
    </div>

    <!-- Map + queue -->
    <section class="split">
      <div class="mirror map-wrap">
        <CampusMap :points="points" :focus="focus" />
        <ul class="legend mono" aria-label="Map key">
          <li><i class="k k--safe" />Safe {{ legend.safe }}</li>
          <li><i class="k k--help" />Help / SOS {{ legend.help }}</li>
          <li><i class="k k--handled" />Handled {{ legend.handled }}</li>
          <li><i class="k k--pending" />No reply {{ legend.pending }}</li>
          <li><i class="k k--person" />{{ live ? 'Outside zone' : 'Registered' }} {{ legend.person }}</li>
          <li v-if="legend.approx"><i class="k k--approx" />No GPS · at their block {{ legend.approx }}</li>
        </ul>
      </div>
      <div class="mirror pad queue stack">
        <div class="spread">
          <h2>Help queue</h2>
          <span class="chip" :class="queue.some((q) => !q.handled) ? 'chip--help chip--live' : 'chip--muted'"
            >{{ queue.filter((q) => !q.handled).length }} open</span
          >
        </div>
        <p v-if="!queue.length" class="muted small">
          Nobody has asked for help. SOS presses from students appear here instantly.
        </p>
        <ul class="list">
          <li v-for="q in queue" :key="q.key" class="item" :class="{ done: q.handled }">
            <div class="spread">
              <b>{{ q.name }}</b>
              <span v-if="q.handled" class="chip chip--handled">handled</span>
              <span v-else class="chip" :class="q.kind === 'sos' ? 'chip--sos' : 'chip--help'">{{ q.kind }}</span>
            </div>
            <p class="mono muted small">{{ q.roll }} · {{ q.building }} · {{ timeAgo(q.at, now) }}</p>
            <p v-if="q.handled" class="mono small handled">Reached · waiting for them to tap “I’m safe”</p>
            <p v-if="q.note" class="note">“{{ q.note }}”</p>
            <div class="row wrap">
              <button v-if="q.lat != null" class="btn btn--sm" @click="focus = q.pin">
                <Icon name="pin" size="14" /> Locate
              </button>
              <button v-if="q.hasPhoto" class="btn btn--sm" @click="viewPhoto(q.id)">
                <Icon name="camera" size="14" /> Photo
              </button>
              <button v-if="!q.handled" class="btn btn--sm btn--safe" @click="handled(q.id)">
                <Icon name="check" size="14" /> Handled
              </button>
            </div>
          </li>
        </ul>
      </div>
    </section>

    <!-- Buildings -->
    <section v-if="s && alert && s.buildings.length" class="mirror pad">
      <h2>By building</h2>
      <table class="tbl">
        <thead>
          <tr>
            <th>Building</th>
            <th>Safe</th>
            <th>Help</th>
            <th>Handled</th>
            <th>No reply</th>
            <th class="w">Progress</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="b in s.buildings" :key="b.name">
            <td>{{ b.name }}</td>
            <td class="mono">{{ b.safe }}</td>
            <td class="mono help">{{ b.help || '' }}</td>
            <td class="mono handled">{{ b.handled || '' }}</td>
            <td class="mono">{{ b.pending }}</td>
            <td>
              <div class="mini">
                <i class="b-safe" :style="{ width: (b.safe / b.total) * 100 + '%' }" /><i
                  class="b-help"
                  :style="{ width: (b.help / b.total) * 100 + '%' }"
                /><i class="b-handled" :style="{ width: (b.handled / b.total) * 100 + '%' }" />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </section>

    <!-- Roster -->
    <section v-if="s && alert" class="mirror pad stack">
      <div class="spread wrap">
        <h2>Roll call</h2>
        <div class="row wrap">
          <input
            v-model="search"
            class="input search"
            placeholder="Search name, roll, building"
            aria-label="Search students"
          />
          <div class="seg" role="tablist" aria-label="Filter">
            <button
              v-for="f in ['all', 'help', 'handled', 'pending', 'safe'] as const"
              :key="f"
              role="tab"
              :aria-selected="filter === f"
              :class="{ on: filter === f }"
              @click="filter = f"
            >
              {{ f === 'pending' ? 'no reply' : f }}
            </button>
          </div>
        </div>
      </div>
      <p v-if="!people.length" class="muted small">No students match.</p>
      <ul class="roster">
        <li v-for="p in people.slice(0, 120)" :key="p.id">
          <span class="dot" :class="`dot--${p.state}`" />
          <span class="nm">{{ p.name }}</span>
          <span class="mono muted small">{{ p.roll }}</span>
          <span class="muted small">{{ p.building }}</span>
          <span class="mono muted small right">
            <button
              v-if="p.state === 'pending' && p.loc_lat != null"
              class="locate"
              :title="`Auto-located ${timeAgo(p.loc_at!, now)} · ±${Math.round(p.loc_acc ?? 0)} m`"
              @click="focus = `d${p.id}`"
            >
              <Icon name="pin" size="12" /> {{ timeAgo(p.loc_at!, now) }}
            </button>
            <template v-else>{{ p.checkin ? timeAgo(p.checkin.updated_at, now) : '—' }}</template>
          </span>
        </li>
      </ul>
    </section>

    <!-- Demo tools -->
    <section class="mirror pad demo row wrap">
      <Icon name="users" />
      <div class="grow">
        <b>Demo tools</b>
        <p class="muted small">
          {{ admin.data?.devices.length ?? 0 }} registered devices. Add fake students to show the tracker working during
          a demo.
        </p>
      </div>
      <button class="btn btn--sm" :disabled="busy" @click="seed">Add 47 demo students</button>
      <button class="btn btn--sm" @click="clearDemo">Clear demo data</button>
    </section>

    <div v-if="photo" class="scrim" @click="photo = null" @keydown.esc="photo = null">
      <img :src="photo" alt="Photo attached to help request" />
    </div>
  </div>
</template>

<style scoped>
.live {
  gap: 16px;
}
.small {
  font-size: 12px;
}
.tight {
  gap: 8px;
}
.head {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 18px;
  align-items: center;
  background: var(--f, var(--paper));
  color: var(--f-on, var(--text));
  border-color: #121014;
  --text: var(--f-on);
  --muted: color-mix(in srgb, var(--f-on) 78%, transparent);
  --rule: var(--f-on);
}
.head--critical {
  --f: var(--p-help);
  --f-on: var(--on-help);
}
.head--warning {
  --f: var(--p-handled);
  --f-on: #121014;
}
.head--info {
  --f: var(--p-info);
  --f-on: #121014;
}
.head h1 {
  font-size: clamp(38px, 5vw, 64px);
  margin: 10px 0 8px;
}
.head .chip {
  background: transparent;
  color: inherit;
  border-color: currentColor;
}
.head .btn--chrome {
  background: #121014;
  color: #fff6ec;
  border-color: #121014;
}
.head .btn--chrome:hover {
  background: #fff6ec;
  color: #121014;
}
.timer {
  display: grid;
  justify-items: end;
  gap: 8px;
}
.clock {
  font-size: 52px;
  font-weight: 500;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}
.empty {
  display: grid;
  gap: 12px;
  justify-items: start;
  padding: 36px 28px;
}
.empty h1 {
  font-size: 72px;
}
.stats {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 12px;
}
.bar,
.mini {
  display: flex;
  height: 10px;
  height: 16px;
  border: 1.5px solid var(--rule);
  overflow: hidden;
  background: var(--paper);
}
.mini {
  height: 8px;
  border-width: 1px;
}
.bar i,
.mini i {
  transition: width 0.5s ease;
}
.b-safe {
  background: var(--p-safe);
}
.b-help {
  background: var(--p-help);
}
.b-handled {
  background: var(--p-handled);
}
.b-pend {
  background: var(--p-warn);
}
.bar i + i,
.mini i + i {
  border-left: 1px solid var(--rule);
}
.split {
  display: grid;
  grid-template-columns: 1.5fr 1fr;
  gap: 16px;
}
.map-wrap {
  padding: 6px;
  min-height: 420px;
  display: grid;
  grid-template-rows: 1fr auto;
  gap: 6px;
}
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  margin: 0;
  padding: 6px 8px 4px;
  list-style: none;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.legend li {
  display: flex;
  align-items: center;
  gap: 6px;
}
.k {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 1.5px solid #121014;
}
.k--safe {
  background: var(--p-safe);
}
.k--help {
  background: var(--p-help);
}
.k--handled {
  background: var(--p-handled);
}
.k--pending {
  background: var(--p-warn);
}
.k--person {
  background: var(--p-info);
}
.k--approx {
  border-style: dashed;
  background: transparent;
}
.queue {
  max-height: 520px;
  overflow: auto;
}
.queue h2,
section > h2 {
  font-size: 26px;
}
.list,
.roster {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 6px;
}
.roster {
  gap: 0;
}
.item {
  padding: 12px;
  border: 1.5px solid var(--rule);
  border-left: 10px solid var(--p-help);
  border-radius: var(--r-sm);
  background: var(--paper);
  display: grid;
  gap: 6px;
}
.item.done {
  border-left-color: var(--p-handled);
  background: color-mix(in srgb, var(--p-handled) 22%, var(--paper));
}
.note {
  font-size: 14px;
  color: var(--text);
  font-weight: 600;
}
.tbl .w {
  width: 32%;
}
.help {
  color: var(--help);
}
.handled {
  color: var(--handled);
}
.search {
  min-height: 38px;
  width: 230px;
}
.seg {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.seg button {
  border: 1.5px solid var(--rule);
  background: none;
  padding: 5px 12px;
  border-radius: 99px;
  cursor: pointer;
  color: var(--text);
  font: 500 11px var(--mono);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.seg .on {
  background: var(--ink);
  color: var(--paper);
}
.roster li {
  display: grid;
  grid-template-columns: 12px minmax(0, 1.5fr) 104px minmax(0, 1fr) 96px;
  gap: 12px;
  align-items: center;
  padding: 10px 8px;
  border-bottom: 1px solid var(--hair);
  transition: background 0.15s ease;
}
.roster li:hover {
  background: var(--paper-2);
}
.roster .nm {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.locate {
  border: 0;
  background: none;
  color: var(--warn);
  font: inherit;
  cursor: pointer;
  padding: 0;
}
.right {
  text-align: right;
}
.dot {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 1.5px solid #121014;
}
.dot--safe {
  background: var(--p-safe);
}
.dot--help {
  background: var(--p-help);
}
.dot--handled {
  background: var(--p-handled);
}
.dot--pending {
  background: var(--p-warn);
}
.grow {
  flex: 1;
  min-width: 200px;
}
.scrim {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  display: grid;
  place-items: center;
  z-index: 1500;
  cursor: zoom-out;
}
.scrim img {
  max-width: 92vw;
  max-height: 88vh;
  border: 2px solid #fff;
}
@media (max-width: 1100px) {
  .split {
    grid-template-columns: 1fr;
  }
  .stats {
    grid-template-columns: repeat(2, 1fr);
  }
}
@media (max-width: 600px) {
  .head {
    grid-template-columns: 1fr;
  }
  .timer {
    justify-items: start;
  }
  .roster li {
    grid-template-columns: 12px 1fr auto;
  }
  .roster li > :nth-child(3),
  .roster li > :nth-child(4) {
    display: none;
  }
}
</style>
