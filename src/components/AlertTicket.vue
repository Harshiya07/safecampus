<script setup lang="ts">
import { clock, timeAgo } from '@/lib/format'
import type { Alert } from '@/types'
defineProps<{ alert: Alert }>()
</script>

<template>
  <article class="ticket mirror" :class="`ticket--${alert.severity}`" role="alert">
    <div class="stripe" aria-hidden="true" />
    <div class="body stack">
      <div class="spread wrap">
        <span class="chip chip--live" :class="`chip--${alert.severity}`">{{ alert.severity }}</span>
        <span class="mono muted small"
          >{{ alert.zone }} · {{ clock(alert.created_at) }} · {{ timeAgo(alert.created_at) }}</span
        >
      </div>
      <h2>{{ alert.title }}</h2>
      <p class="msg">{{ alert.message }}</p>
    </div>
  </article>
</template>

<style scoped>
.ticket {
  display: grid;
  grid-template-columns: 10px 1fr;
}
.stripe {
  background: repeating-linear-gradient(-45deg, var(--tone) 0 8px, rgba(0, 0, 0, 0.5) 8px 16px);
  opacity: 0.9;
}
.ticket--critical {
  --tone: var(--help);
}
.ticket--warning {
  --tone: var(--warn);
}
.ticket--info {
  --tone: var(--info);
}
.body {
  padding: 18px 20px 20px;
}
h2 {
  font-size: clamp(24px, 6vw, 32px);
}
.msg {
  color: #cfd8e1;
  font-size: 16px;
}
.small {
  font-size: 12px;
}
</style>
