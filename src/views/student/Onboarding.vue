<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useStudent } from '@/stores/student'
import { useToast } from '@/stores/toast'
import { BUILDINGS } from '../../../shared/campus'

const emit = defineEmits<{ done: [] }>()
const student = useStudent()
const toast = useToast()
const form = reactive({
  name: student.profile?.name ?? '',
  roll: student.profile?.roll ?? '',
  building: student.profile?.building ?? ''
})
const busy = ref(false)

async function submit() {
  busy.value = true
  try {
    await student.register({ ...form })
    toast.ok('You’re registered. Alerts for your area will appear here.')
    emit('done')
  } catch (e) {
    toast.err(e instanceof Error ? e.message : 'Could not register — check your connection')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="onboard stack">
    <div class="intro stack">
      <span class="eyebrow">Step 1 of 1 · 20 seconds</span>
      <h1>When something happens on campus, you tap once and we know you’re okay.</h1>
      <p class="muted">
        Security uses this to see who is safe and who needs help during fires, lockdowns, floods and drills. Your
        location is only sent when you check in.
      </p>
    </div>
    <form class="mirror pad stack" @submit.prevent="submit">
      <label class="field"
        ><span>Full name</span>
        <input
          v-model.trim="form.name"
          class="input"
          required
          autocomplete="name"
          maxlength="80"
          placeholder="e.g. Harshiya Joshi"
        />
      </label>
      <label class="field"
        ><span>Roll number</span>
        <input
          v-model.trim="form.roll"
          class="input mono"
          required
          inputmode="numeric"
          maxlength="20"
          placeholder="1023xxxxx"
        />
      </label>
      <label class="field"
        ><span>Where you usually are</span>
        <select v-model="form.building" class="input" required>
          <option value="" disabled>Choose hostel / block</option>
          <option v-for="b in BUILDINGS" :key="b.name" :value="b.name">{{ b.name }}</option>
        </select>
      </label>
      <button class="btn btn--chrome btn--block" :disabled="busy">{{ busy ? 'Registering…' : 'Continue' }}</button>
    </form>
  </section>
</template>

<style scoped>
.onboard {
  gap: 22px;
  padding-top: 8px;
}
h1 {
  font-size: clamp(28px, 7.5vw, 40px);
  font-weight: 800;
}
</style>
