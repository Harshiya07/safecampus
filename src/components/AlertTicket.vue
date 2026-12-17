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
/* The one loud thing on screen: a raised card filled with the severity colour */
.ticket {
  display: grid;
  grid-template-columns: 12px 1fr;
  overflow: hidden;
  color: #fff;
  background: linear-gradient(140deg, var(--a), var(--b));
  box-shadow:
    10px 10px 24px color-mix(in srgb, var(--b) 40%, transparent),
    -8px -8px 18px var(--hi),
    inset 0 1px 0 rgba(255, 255, 255, 0.4);
}
.stripe {
  background: repeating-linear-gradient(-45deg, rgba(255, 255, 255, 0.85) 0 8px, rgba(0, 0, 0, 0.28) 8px 16px);
}
.ticket--critical {
  --a: #ff4d2e;
  --b: #c8150c;
}
.ticket--warning {
  --a: #ffc93d;
  --b: #f07a00;
}
.ticket--info {
  --a: #6c9cff;
  --b: #2f5fd0;
}
.ticket .chip {
  color: #fff;
  background: rgba(255, 255, 255, 0.2);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35);
}
.ticket .muted {
  color: rgba(255, 255, 255, 0.82);
}
.body {
  padding: 18px 20px 20px;
}
h2 {
  font-size: clamp(24px, 6vw, 32px);
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.12);
}
.msg {
  color: rgba(255, 255, 255, 0.95);
  font-size: 16px;
  font-weight: 600;
}
.small {
  font-size: 12px;
}
</style>
