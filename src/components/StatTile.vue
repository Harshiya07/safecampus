<script setup lang="ts">
defineProps<{
  label: string
  value: number | string
  tone?: 'safe' | 'help' | 'handled' | 'warn' | 'info'
  hint?: string
}>()
</script>

<template>
  <div class="tile mirror" :class="tone && ['tinted', `tone-${tone}`]">
    <span class="slash">{{ label }}</span>
    <span class="num">{{ value }}</span>
    <span v-if="hint" class="hint mono">{{ hint }}</span>
  </div>
</template>

<style scoped>
.tile {
  padding: 12px 14px 14px;
  display: grid;
  gap: 12px;
  align-content: start;
}
.slash {
  font-size: 10px;
}
.num {
  font-size: clamp(40px, 5vw, 60px);
}
.hint {
  font-size: 11px;
  color: var(--muted);
}
</style>
