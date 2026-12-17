<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api } from '@/lib/api'
import { dateTime, elapsed } from '@/lib/format'
import type { Alert } from '@/types'

const rows = ref<Alert[] | null>(null)
const error = ref('')
onMounted(async () => {
  try {
    rows.value = await api<Alert[]>('/api/alerts', { admin: true })
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load'
  }
})
</script>

<template>
  <section class="mirror pad stack">
    <span class="eyebrow">Audit trail</span>
    <h1>Alert history</h1>
    <p v-if="error" class="chip chip--critical">{{ error }}</p>
    <p v-else-if="rows && !rows.length" class="muted">No alerts sent yet.</p>
    <div v-else class="scroll">
      <table class="tbl">
        <thead>
          <tr>
            <th>Sent</th>
            <th>Alert</th>
            <th>Zone</th>
            <th>Responses</th>
            <th>Need help</th>
            <th>Open for</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in rows ?? []" :key="a.id">
            <td class="mono">{{ dateTime(a.created_at) }}</td>
            <td>
              <span class="chip" :class="`chip--${a.severity}`">{{ a.severity }}</span> <b>{{ a.title }}</b>
            </td>
            <td>{{ a.zone }}</td>
            <td class="mono">{{ a.responses }}</td>
            <td class="mono" :class="{ help: a.help }">{{ a.help }}</td>
            <td class="mono">{{ a.resolved_at ? elapsed(a.created_at, +new Date(a.resolved_at)) : '—' }}</td>
            <td>
              <span class="chip" :class="a.status === 'active' ? 'chip--safe chip--live' : 'chip--muted'">{{
                a.status
              }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
h1 {
  font-size: 34px;
}
.scroll {
  overflow-x: auto;
}
.tbl {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
  min-width: 760px;
}
.tbl th {
  text-align: left;
  font: 600 11px var(--mono);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--muted);
  padding: 8px 6px;
  border-bottom: 1px solid var(--line);
}
.tbl td {
  padding: 12px 6px;
  border-bottom: 1px solid var(--line);
  vertical-align: middle;
}
.help {
  color: var(--help);
}
</style>
