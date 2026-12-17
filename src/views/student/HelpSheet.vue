<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Icon from '@/components/Icon.vue'
import { compressImage } from '@/lib/device-features'

const emit = defineEmits<{ close: []; send: [{ note: string; photo?: string }] }>()
defineProps<{ busy: boolean }>()
const note = ref('')
const photo = ref<string>()
const fileInput = ref<HTMLInputElement>()
const noteInput = ref<HTMLTextAreaElement>()

// `autofocus` is ignored on elements inserted after page load, so focus explicitly
onMounted(() => noteInput.value?.focus())

async function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (file) photo.value = await compressImage(file)
}
</script>

<template>
  <div class="scrim" @click.self="emit('close')">
    <form
      class="sheet mirror stack"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-title"
      @submit.prevent="emit('send', { note, photo })"
      @keydown.esc="emit('close')"
    >
      <div class="spread">
        <h2 id="help-title">Request help</h2>
        <button type="button" class="btn btn--sm" aria-label="Close" @click="emit('close')">
          <Icon name="x" size="16" />
        </button>
      </div>
      <p class="muted">
        Your live location is attached automatically. Add anything that helps responders reach you faster.
      </p>
      <label class="field"
        ><span>What’s happening?</span>
        <textarea
          ref="noteInput"
          v-model="note"
          class="input"
          maxlength="300"
          placeholder="e.g. 2nd floor, room 214 — door is jammed"
        />
      </label>
      <div class="row">
        <button type="button" class="btn btn--sm" @click="fileInput?.click()">
          <Icon name="camera" size="16" /> {{ photo ? 'Retake photo' : 'Add photo' }}
        </button>
        <input ref="fileInput" type="file" accept="image/*" capture="environment" class="sr-only" @change="onFile" />
        <img v-if="photo" :src="photo" alt="Attached photo preview" class="thumb" />
      </div>
      <button class="btn btn--help btn--block" :disabled="busy">
        <Icon name="lifebuoy" /> {{ busy ? 'Sending…' : 'Send help request' }}
      </button>
    </form>
  </div>
</template>

<style scoped>
.scrim {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: color-mix(in srgb, var(--text) 30%, transparent);
  backdrop-filter: blur(3px);
  display: grid;
  align-items: end;
  justify-items: center;
}
.sheet {
  width: min(100%, 520px);
  padding: 22px 20px calc(22px + env(safe-area-inset-bottom));
  border-radius: 26px 26px 0 0;
  background: var(--bg);
  box-shadow: 0 -12px 30px var(--lo);
  animation: up 0.25s ease;
}
@keyframes up {
  from {
    transform: translateY(30px);
    opacity: 0;
  }
}
.thumb {
  width: 46px;
  height: 46px;
  border-radius: 10px;
  object-fit: cover;
  box-shadow: var(--raised-sm);
}
</style>
