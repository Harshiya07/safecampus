<script setup lang="ts">
import { clock, timeAgo } from '@/lib/format'
import type { Alert } from '@/types'
defineProps<{ alert: Alert }>()
</script>

<template>
  <article class="ticket mirror" :class="`ticket--${alert.severity}`" role="alert">
    <div class="slash">
      <span>Alert / {{ alert.severity }}</span>
      <span>{{ alert.zone }} · {{ clock(alert.created_at) }} · {{ timeAgo(alert.created_at) }}</span>
    </div>
    <span class="star" aria-hidden="true">✳</span>
    <h2>{{ alert.title }}</h2>
    <p class="msg">{{ alert.message }}</p>
    <div class="stripe" aria-hidden="true" />
  </article>
</template>

<style scoped>
/* The one loud thing on screen: a solid printed block in the severity colour */
.ticket {
  display: grid;
  gap: 12px;
  padding: 16px 18px 0;
  overflow: hidden;
  background: var(--f);
  color: var(--f-on);
  border-color: #121014;
  --rule: var(--f-on);
  --hair: color-mix(in srgb, var(--f-on) 35%, transparent);
}
.ticket--critical {
  --f: var(--p-help);
  --f-on: var(--on-help);
}
.ticket--warning {
  --f: var(--p-handled);
  --f-on: #121014;
}
.ticket--info {
  --f: var(--p-info);
  --f-on: #121014;
}
.slash {
  font-size: 10px;
}
.slash span:last-child {
  text-align: right;
  opacity: 0.85;
}
.star {
  position: absolute;
  right: 16px;
  top: 38px;
  font-size: 34px;
  line-height: 1;
}
h2 {
  font-size: clamp(34px, 10vw, 46px);
  padding-right: 40px;
  margin-top: 10px;
}
.msg {
  font-size: 16px;
  font-weight: 500;
  max-width: 40ch;
}
.stripe {
  height: 12px;
  margin: 6px -18px 0;
  border-top: 1.5px solid #121014;
  background: repeating-linear-gradient(-45deg, #121014 0 8px, var(--f) 8px 16px);
}
</style>
