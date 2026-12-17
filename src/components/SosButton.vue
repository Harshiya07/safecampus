<script setup lang="ts">
/**
 * Press-and-hold SOS. Holding (pointer or Space/Enter) for HOLD_MS fills the ring;
 * releasing early cancels — this prevents pocket-dials.
 */
import { onBeforeUnmount, ref } from 'vue'

const emit = defineEmits<{ fire: [] }>()
const props = defineProps<{ disabled?: boolean }>()
const HOLD_MS = 1600
const progress = ref(0)
let raf = 0
let startedAt = 0

function tick(t: number) {
  progress.value = Math.min(1, (t - startedAt) / HOLD_MS)
  if (progress.value >= 1) {
    stop()
    emit('fire')
    return
  }
  raf = requestAnimationFrame(tick)
}
function start() {
  if (props.disabled || raf) return
  startedAt = performance.now()
  navigator.vibrate?.(30)
  raf = requestAnimationFrame(tick)
}
function stop() {
  cancelAnimationFrame(raf)
  raf = 0
  progress.value = 0
}
function onKey(e: KeyboardEvent, down: boolean) {
  if (e.key !== ' ' && e.key !== 'Enter') return
  e.preventDefault()
  if (down) {
    if (!e.repeat) start()
  } else stop()
}
onBeforeUnmount(stop)

const C = 2 * Math.PI * 70
</script>

<template>
  <button
    class="sos"
    type="button"
    :disabled="props.disabled"
    :aria-label="`Emergency SOS. Press and hold for ${HOLD_MS / 1000} seconds to send your location to campus security.`"
    @pointerdown.prevent="start"
    @pointerup="stop"
    @pointerleave="stop"
    @pointercancel="stop"
    @keydown="onKey($event, true)"
    @keyup="onKey($event, false)"
    @contextmenu.prevent
  >
    <svg viewBox="0 0 160 160" aria-hidden="true">
      <circle cx="80" cy="80" r="70" class="track" />
      <circle cx="80" cy="80" r="70" class="fill" :stroke-dasharray="C" :stroke-dashoffset="C * (1 - progress)" />
    </svg>
    <span class="face">
      <b>SOS</b>
      <small>{{ progress > 0 ? 'keep holding' : 'hold' }}</small>
    </span>
  </button>
</template>

<style scoped>
.sos {
  position: relative;
  width: 168px;
  height: 168px;
  border: 0;
  background: none;
  padding: 0;
  cursor: pointer;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  border-radius: 50%;
}
.sos:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
svg {
  position: absolute;
  inset: 0;
  transform: rotate(-90deg);
}
.track {
  fill: none;
  stroke: rgba(255, 255, 255, 0.08);
  stroke-width: 6;
}
.fill {
  fill: none;
  stroke: var(--help);
  stroke-width: 6;
  stroke-linecap: round;
  filter: drop-shadow(0 0 8px rgba(255, 90, 78, 0.7));
}
.face {
  position: absolute;
  inset: 16px;
  border-radius: 50%;
  display: grid;
  place-content: center;
  text-align: center;
  background:
    radial-gradient(circle at 32% 26%, rgba(255, 255, 255, 0.55), rgba(255, 255, 255, 0) 34%),
    radial-gradient(circle at 50% 60%, #ff6b5f, #b3241b 70%, #6e100b);
  box-shadow:
    inset 0 2px 1px rgba(255, 255, 255, 0.45),
    inset 0 -10px 20px rgba(0, 0, 0, 0.35),
    0 18px 40px -12px rgba(255, 70, 60, 0.6);
  transition: transform 0.15s ease;
}
.sos:active .face {
  transform: scale(0.96);
}
b {
  font: 800 34px/1 var(--display);
  letter-spacing: 0.04em;
  color: #fff;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.3);
}
small {
  font: 600 10px/1.6 var(--mono);
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.8);
}
</style>
