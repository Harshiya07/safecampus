<script setup lang="ts">
import { useToast } from '@/stores/toast'
const toast = useToast()
</script>

<template>
  <div class="toaster" role="status" aria-live="polite">
    <TransitionGroup name="t">
      <div v-for="t in toast.items" :key="t.id" class="toast mirror" :class="`toast--${t.tone}`">{{ t.text }}</div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toaster {
  position: fixed;
  left: 50%;
  bottom: calc(20px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  display: grid;
  gap: 8px;
  z-index: 2000;
  width: min(92vw, 420px);
}
.toast {
  padding: 12px 16px;
  font-weight: 500;
  box-shadow: var(--pop);
  border-left: 10px solid var(--p-info);
}
.toast--ok {
  border-left-color: var(--p-safe);
}
.toast--err {
  border-left-color: var(--p-help);
}
.t-enter-active,
.t-leave-active {
  transition: all 0.25s ease;
}
.t-enter-from,
.t-leave-to {
  opacity: 0;
  transform: translateY(10px);
}
</style>
