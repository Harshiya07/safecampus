<script setup lang="ts">
/**
 * Mirror-glass replacement for <select>: the native option list can't be styled, so it broke
 * the design. Keyboard: ↑/↓ to move, Enter/Space to pick, Esc to close, type to jump.
 * The list is teleported to <body> so glass cards (overflow: hidden) don't clip it.
 */
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'

const props = defineProps<{ options: string[]; placeholder?: string; label: string; required?: boolean }>()
const model = defineModel<string>({ required: true })

const open = ref(false)
const active = ref(0)
const trigger = ref<HTMLButtonElement>()
const list = ref<HTMLUListElement>()
const pos = ref({ top: 0, left: 0, width: 0, up: false })
const id = `gs-${Math.random().toString(36).slice(2, 8)}`
const shown = computed(() => model.value || props.placeholder || '')

function place() {
  const r = trigger.value!.getBoundingClientRect()
  const height = Math.min(props.options.length * 44 + 12, 320)
  const up = r.bottom + height + 8 > window.innerHeight && r.top > height
  pos.value = { top: up ? r.top - height - 6 : r.bottom + 6, left: r.left, width: r.width, up }
}

async function show() {
  place()
  active.value = Math.max(0, props.options.indexOf(model.value))
  open.value = true
  await nextTick()
  list.value?.focus()
  scrollActive()
  window.addEventListener('scroll', close, true)
  window.addEventListener('resize', close)
}

function close() {
  if (!open.value) return
  open.value = false
  window.removeEventListener('scroll', close, true)
  window.removeEventListener('resize', close)
  trigger.value?.focus()
}

function pick(i: number) {
  model.value = props.options[i]
  close()
}

function scrollActive() {
  list.value?.children[active.value]?.scrollIntoView({ block: 'nearest' })
}

function onKey(e: KeyboardEvent) {
  const n = props.options.length
  if (e.key === 'ArrowDown') active.value = (active.value + 1) % n
  else if (e.key === 'ArrowUp') active.value = (active.value - 1 + n) % n
  else if (e.key === 'Home') active.value = 0
  else if (e.key === 'End') active.value = n - 1
  else if (e.key === 'Enter' || e.key === ' ') return (e.preventDefault(), pick(active.value))
  else if (e.key === 'Escape' || e.key === 'Tab') return close()
  else if (e.key.length === 1) {
    const i = props.options.findIndex((o) => o.toLowerCase().startsWith(e.key.toLowerCase()))
    if (i >= 0) active.value = i
  } else return
  e.preventDefault()
  scrollActive()
}

onBeforeUnmount(close)
</script>

<template>
  <div class="gs">
    <button
      ref="trigger"
      type="button"
      class="input gs-trigger"
      :class="{ placeholder: !model, open }"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="id"
      :aria-label="`${label}: ${model || 'not chosen'}`"
      @click="open ? close() : show()"
      @keydown.down.prevent="show"
      @keydown.up.prevent="show"
    >
      <span>{{ shown }}</span>
      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
        <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      </svg>
    </button>
    <!-- Lets the browser's built-in "please fill in" check still work inside forms -->
    <input v-if="required" class="gs-proxy" :value="model" required tabindex="-1" aria-hidden="true" />

    <Teleport to="body">
      <div v-if="open" class="gs-scrim" @pointerdown="close" />
      <ul
        v-if="open"
        :id="id"
        ref="list"
        class="mirror gs-list"
        :class="{ up: pos.up }"
        role="listbox"
        tabindex="-1"
        :aria-label="label"
        :aria-activedescendant="`${id}-${active}`"
        :style="{ top: pos.top + 'px', left: pos.left + 'px', width: pos.width + 'px' }"
        @keydown="onKey"
      >
        <li
          v-for="(o, i) in options"
          :id="`${id}-${i}`"
          :key="o"
          role="option"
          :aria-selected="o === model"
          :class="{ active: i === active, selected: o === model }"
          @pointerenter="active = i"
          @click="pick(i)"
        >
          <span>{{ o }}</span>
          <svg v-if="o === model" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m5 12 5 5 9-10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
          </svg>
        </li>
      </ul>
    </Teleport>
  </div>
</template>

<style scoped>
.gs {
  position: relative;
}
.gs-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  text-align: left;
  cursor: pointer;
  color: var(--text);
  font: inherit;
}
.gs-trigger.placeholder span {
  color: var(--faint);
}
.gs-trigger svg {
  color: var(--muted);
  transition: transform 0.18s ease;
}
.gs-trigger.open {
  box-shadow:
    var(--inset),
    0 0 0 2px color-mix(in srgb, var(--accent) 45%, transparent);
}
.gs-trigger.open svg {
  transform: rotate(180deg);
}
.gs-proxy {
  position: absolute;
  inset: auto 0 0;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}
.gs-scrim {
  position: fixed;
  inset: 0;
  z-index: 90;
}
.gs-list {
  position: fixed;
  z-index: 91;
  margin: 0;
  padding: 6px;
  list-style: none;
  max-height: 320px;
  overflow-y: auto;
  border-radius: 16px;
  background: var(--bg);
  box-shadow: var(--raised);
  animation: drop 0.16s ease-out;
}
.gs-list.up {
  animation-name: rise;
}
.gs-list:focus {
  outline: none;
}
.gs-list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 40px;
  padding: 0 12px;
  border-radius: 10px;
  cursor: pointer;
  color: var(--muted);
  font-size: 15px;
}
.gs-list li.active {
  background: var(--bg);
  color: var(--text);
  box-shadow: var(--inset-sm);
}
.gs-list li.selected {
  color: var(--text);
  font-weight: 600;
}
.gs-list li svg {
  color: var(--safe);
}
@keyframes drop {
  from {
    opacity: 0;
    transform: translateY(-6px);
  }
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
</style>
