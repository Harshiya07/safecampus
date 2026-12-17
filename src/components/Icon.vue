<script setup lang="ts">
/** Small hand-picked stroke icon set (24px grid) — no icon font needed. */
const props = defineProps<{ name: keyof typeof PATHS; size?: number | string }>()
</script>

<script lang="ts">
const PATHS = {
  check: 'M5 12.5l4.5 4.5L19 7.5',
  lifebuoy:
    'M12 3a9 9 0 100 18 9 9 0 000-18zm0 5a4 4 0 100 8 4 4 0 000-8zM5.6 5.6l3.6 3.6m5.6 5.6l3.6 3.6m0-12.8l-3.6 3.6m-5.6 5.6l-3.6 3.6',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 1114 0C19 14.8 12 21 12 21zm0-9a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  camera: 'M4 8h3l1.5-2.5h7L17 8h3v11H4V8zm8 9a3.5 3.5 0 100-7 3.5 3.5 0 000 7z',
  bell: 'M6 16V11a6 6 0 1112 0v5l1.5 2h-15L6 16zm4 4h4',
  offline:
    'M3 3l18 18M8.5 16.5a5 5 0 017 0M5 12.6a10 10 0 015.2-2.5M19 12.6a10 10 0 00-2.4-1.7M2 9a15 15 0 014.4-2.6M22 9a15 15 0 00-8.7-3.9M12 20h.01',
  siren: 'M7 18v-5a5 5 0 0110 0v5M5 18h14v3H5zM12 3v2M4.2 6.2l1.4 1.4M19.8 6.2l-1.4 1.4',
  plus: 'M12 5v14M5 12h14',
  radar: 'M12 12l6-6M12 3a9 9 0 109 9M12 7a5 5 0 105 5',
  history: 'M3 12a9 9 0 103-6.7L3 8M3 3v5h5M12 7v5l3 2',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  x: 'M6 6l12 12M18 6L6 18',
  users: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20a6.5 6.5 0 0113 0M16 4.5a3.5 3.5 0 010 6.5M18 14a6 6 0 013.5 6',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  shield: 'M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6l8-3z'
} as const
</script>

<template>
  <svg
    :width="props.size ?? 20"
    :height="props.size ?? 20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="PATHS[props.name]" />
  </svg>
</template>
