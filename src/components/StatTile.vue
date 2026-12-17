<script setup lang="ts">
defineProps<{
  label: string
  value: number | string
  tone?: 'safe' | 'help' | 'handled' | 'warn' | 'info'
  hint?: string
}>()
</script>

<template>
  <div class="tile mirror" :class="tone && [`tile--${tone}`, 'tinted', `tone-${tone}`]">
    <span class="eyebrow">{{ label }}</span>
    <span class="num">{{ value }}</span>
    <span v-if="hint" class="hint mono">{{ hint }}</span>
  </div>
</template>

<style scoped>
.tile {
  padding: 16px 18px;
  display: grid;
  gap: 10px;
  border-radius: 18px;
}
.tile::after {
  content: '';
  position: absolute;
  left: 18px;
  top: 0;
  width: 34px;
  height: 4px;
  border-radius: 0 0 4px 4px;
  background: var(--tone, var(--muted));
}
.tile--safe {
  --tone: var(--safe);
}
.tile--handled {
  --tone: var(--handled);
}
.tile--handled .num {
  color: var(--handled);
}
.tile--help {
  --tone: var(--help);
}
.tile--warn {
  --tone: var(--warn);
}
.tile--info {
  --tone: var(--info);
}
.tile--help .num {
  color: var(--help);
}
.tile[class*='tile--'] .num {
  color: color-mix(in srgb, var(--tone) 88%, #000);
}
.hint {
  font-size: 11px;
  color: var(--muted);
}
</style>
