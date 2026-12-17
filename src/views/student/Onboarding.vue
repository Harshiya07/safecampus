<script setup lang="ts">
import GlassSelect from '@/components/GlassSelect.vue'
import { reactive, ref } from 'vue'
import { useStudent } from '@/stores/student'
import { useToast } from '@/stores/toast'
import { BUILDINGS } from '../../../shared/campus'
import type { Role } from '@/types'

const emit = defineEmits<{ done: [] }>()
const student = useStudent()
const toast = useToast()
const form = reactive({
  name: student.profile?.name ?? student.user?.name ?? '',
  role: student.profile?.role ?? ('student' as Role),
  roll: student.profile?.roll ?? '',
  building: student.profile?.building ?? ''
})
const busy = ref(false)

async function submit() {
  busy.value = true
  try {
    await student.register({ ...form })
    // Triggers the browser / Android "Allow location?" prompt
    await student.shareLocation().catch(() => false)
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
      <div class="slash">
        <span>Profile / step 03</span><span>{{ student.user?.email }}</span>
      </div>
      <h1>Where should security <span class="serif accent">look for you?</span></h1>
      <p class="muted">
        While you’re signed in, SafeCampus shares your phone’s location with campus security so they can reach you in an
        emergency — even if you can’t answer. Your browser will ask for location permission next.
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
      <div class="field">
        <span>I am</span>
        <div class="seg" role="radiogroup" aria-label="Role">
          <button
            v-for="r in ['student', 'faculty'] as const"
            :key="r"
            type="button"
            role="radio"
            :aria-checked="form.role === r"
            :class="{ on: form.role === r }"
            @click="form.role = r"
          >
            {{ r === 'student' ? 'Student' : 'Faculty / staff' }}
          </button>
        </div>
      </div>
      <label class="field"
        ><span>{{ form.role === 'student' ? 'Roll number' : 'Employee ID (optional)' }}</span>
        <input
          v-model.trim="form.roll"
          class="input mono"
          :required="form.role === 'student'"
          inputmode="numeric"
          maxlength="20"
          :placeholder="form.role === 'student' ? '1023xxxxx' : 'e.g. 4521'"
        />
      </label>
      <div class="field">
        <span>Where you usually are</span>
        <GlassSelect
          v-model="form.building"
          :options="BUILDINGS.map((b) => b.name)"
          placeholder="Choose hostel / block"
          label="Where you usually are"
          required
        />
      </div>
      <button class="btn btn--chrome btn--block" :disabled="busy">
        {{ busy ? 'Registering…' : 'Continue & allow location' }}
      </button>
    </form>
  </section>
</template>

<style scoped>
.onboard {
  gap: 22px;
  padding-top: 8px;
}
h1 {
  font-size: clamp(36px, 11vw, 52px);
  margin-top: 6px;
}
.slash span:last-child {
  text-transform: none;
  letter-spacing: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.seg {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.seg button {
  border: 1.5px solid var(--rule);
  border-radius: 999px;
  padding: 10px;
  background: none;
  color: var(--text);
  font: 600 12px var(--body);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  cursor: pointer;
}
.seg button.on {
  background: var(--ink);
  color: var(--paper);
}
</style>
