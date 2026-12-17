<script setup lang="ts">
/** Leaflet map with status-coloured pins. Re-renders pins when `points` change; pans to `focus`. */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { CAMPUS } from '../../shared/campus'

export interface MapPoint {
  id: string | number
  lat: number
  lng: number
  tone: 'safe' | 'help' | 'sos' | 'handled' | 'pending' | 'person'
  label: string
  /** No GPS fix: placed at the person's hostel / block instead */
  approx?: boolean
}

const props = defineProps<{ points: MapPoint[]; focus?: string | number | null }>()
const el = ref<HTMLDivElement>()
let map: L.Map | undefined
let layer: L.LayerGroup | undefined
let fitted = false

function render() {
  if (!map || !layer) return
  layer.clearLayers()
  for (const p of props.points) {
    const icon = L.divIcon({
      className: '',
      html: `<span class="pin pin--${p.tone}${p.approx ? ' pin--approx' : ''}"></span>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9]
    })
    // Urgent people sit on top of the crowd
    const z = { sos: 500, help: 500, handled: 400, pending: 300, safe: 200, person: 100 }[p.tone]
    L.marker([p.lat, p.lng], { icon, title: p.label, alt: p.label, zIndexOffset: z }).bindTooltip(p.label).addTo(layer)
  }
  if (!fitted && props.points.length > 1) {
    map.invalidateSize()
    map.fitBounds(L.latLngBounds(props.points.map((p) => [p.lat, p.lng])), { padding: [30, 30], maxZoom: 17 })
    fitted = true
  }
}

onMounted(() => {
  map = L.map(el.value!, { zoomControl: true, attributionControl: true, scrollWheelZoom: false }).setView(
    CAMPUS.center,
    CAMPUS.zoom
  )
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map)
  layer = L.layerGroup().addTo(map)
  render()
})
onBeforeUnmount(() => map?.remove())

watch(() => props.points, render, { deep: true })
watch(
  () => props.focus,
  (id) => {
    const p = props.points.find((x) => x.id === id)
    if (p && map) map.flyTo([p.lat, p.lng], 18, { duration: 0.6 })
  }
)
</script>

<template>
  <div ref="el" class="map" role="region" aria-label="Campus map of check-ins" />
</template>

<style scoped>
.map {
  width: 100%;
  height: 100%;
  min-height: 320px;
  border-radius: var(--r-sm);
  background: var(--paper-2);
}
:deep(.leaflet-container) {
  font-family: var(--body);
}
/* Soft map without an API key: calm the standard OSM tiles so status pins stand out */
:deep(.leaflet-tile-pane) {
  filter: var(--map-filter);
}
:deep(.leaflet-tooltip) {
  background: var(--paper);
  color: var(--text);
  border: 1.5px solid var(--rule);
  border-radius: var(--r-sm);
  box-shadow: none;
  font-weight: 600;
  font-size: 12px;
}
:deep(.leaflet-control-attribution) {
  background: color-mix(in srgb, var(--paper) 88%, transparent);
  color: var(--faint);
  font-size: 10px;
}
:deep(.leaflet-control-attribution a) {
  color: var(--muted);
}
:deep(.leaflet-bar a) {
  background: var(--paper);
  color: var(--text);
  border-color: var(--rule);
}
:deep(.pin) {
  display: block;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1.5px solid #121014;
}
:deep(.pin--safe) {
  background: var(--p-safe);
  width: 12px;
  height: 12px;
  margin: 3px;
}
:deep(.pin--person) {
  background: var(--p-info);
  width: 12px;
  height: 12px;
  margin: 3px;
}
:deep(.pin--handled) {
  background: var(--p-handled);
  width: 16px;
  height: 16px;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--p-handled) 45%, transparent);
}
:deep(.pin--pending) {
  background: var(--p-warn);
  width: 14px;
  height: 14px;
  margin: 2px;
}
:deep(.pin--approx) {
  border-style: dashed;
  opacity: 0.75;
}
:deep(.pin--help),
:deep(.pin--sos) {
  background: var(--p-help);
  animation: ping 1.6s ease-out infinite;
}
@keyframes ping {
  0% {
    box-shadow: 0 0 0 0 color-mix(in srgb, var(--help) 70%, transparent);
  }
  100% {
    box-shadow: 0 0 0 16px transparent;
  }
}
</style>
