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
      <span class="eyebrow">Almost done · {{ student.user?.email }}</span>
      <h1>Tell security where to look for you.</h1>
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
  font-size: clamp(28px, 7.5vw, 40px);
  font-weight: 800;
}
.seg {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  border-radius: 16px;
  background: var(--bg);
  box-shadow: var(--inset);
}
.seg button {
  border: 0;
  border-radius: 10px;
  padding: 10px;
  background: none;
  color: var(--muted);
  font: 600 14px var(--body);
  cursor: pointer;
}
.seg button.on {
  background: linear-gradient(145deg, var(--g-accent));
  color: var(--on-fill);
  box-shadow: 3px 3px 8px color-mix(in srgb, var(--accent) 35%, transparent);
}
</style>
