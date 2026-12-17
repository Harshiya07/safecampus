<script setup lang="ts">
import GlassSelect from '@/components/GlassSelect.vue'
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '@/components/Icon.vue'
import { api } from '@/lib/api'
import { useToast } from '@/stores/toast'
import { ALL_CAMPUS, BUILDINGS, type Severity } from '../../../shared/campus'

const router = useRouter()
const toast = useToast()
const busy = ref(false)

const TEMPLATES: { label: string; severity: Severity; title: string; message: string }[] = [
  {
    label: 'Fire',
    severity: 'critical',
    title: 'Fire reported — evacuate now',
    message: 'Leave by the nearest stairwell. Do not use lifts. Gather at the assembly point and check in below.'
  },
  {
    label: 'Earthquake',
    severity: 'critical',
    title: 'Earthquake — drop, cover, hold',
    message: 'Stay away from windows. When shaking stops, move to open ground and check in.'
  },
  {
    label: 'Lockdown',
    severity: 'critical',
    title: 'Lockdown in effect',
    message: 'Stay indoors, lock doors, silence your phone. Do not open doors for anyone until security confirms.'
  },
  {
    label: 'Medical',
    severity: 'warning',
    title: 'Medical emergency on campus',
    message: 'Keep the area clear for the ambulance. Students nearby, please confirm you are safe.'
  },
  {
    label: 'Weather',
    severity: 'warning',
    title: 'Severe weather warning',
    message: 'Heavy rain and waterlogging expected. Avoid low-lying roads and stay indoors where possible.'
  },
  {
    label: 'Drill',
    severity: 'info',
    title: 'Evacuation drill',
    message: 'This is a drill. Please walk to your assembly point and check in so we can time our response.'
  }
]

const form = reactive({ title: '', message: '', severity: 'critical' as Severity, zone: ALL_CAMPUS })
const zones = [ALL_CAMPUS, ...BUILDINGS.map((b) => b.name)]
const ready = computed(() => form.title.trim() && form.message.trim())

function use(t: (typeof TEMPLATES)[number]) {
  Object.assign(form, { title: t.title, message: t.message, severity: t.severity })
}

async function send() {
  if (!confirm(`Send this ${form.severity} alert to ${form.zone}?`)) return
  busy.value = true
  try {
    const r = await api<{ pushed: number }>('/api/alerts', { method: 'POST', body: form, admin: true })
    toast.ok(
      r.pushed
        ? `Alert sent · push delivered to ${r.pushed} devices`
        : 'Alert is live · students will see it within seconds'
    )
    router.push('/admin')
  } catch (e) {
    toast.err(e instanceof Error ? e.message : 'Could not send alert')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="compose">
    <form class="mirror pad stack" @submit.prevent="send">
      <span class="eyebrow">Broadcast</span>
      <h1>New alert</h1>

      <div class="stack tight">
        <span class="eyebrow">Start from a template</span>
        <div class="tpl">
          <button
            v-for="t in TEMPLATES"
            :key="t.label"
            type="button"
            class="btn btn--sm"
            :class="{ on: form.title === t.title }"
            @click="use(t)"
          >
            {{ t.label }}
          </button>
        </div>
      </div>

      <fieldset class="sev">
        <legend class="eyebrow">Severity</legend>
        <label
          v-for="v in ['critical', 'warning', 'info'] as const"
          :key="v"
          :class="['opt', `opt--${v}`, { on: form.severity === v }]"
        >
          <input v-model="form.severity" type="radio" name="sev" :value="v" class="sr-only" /> {{ v }}
        </label>
      </fieldset>

      <div class="field">
        <span>Who receives it</span>
        <GlassSelect v-model="form.zone" :options="zones" label="Who receives it" />
      </div>
      <label class="field"
        ><span>Headline · {{ form.title.length }}/80</span>
        <input v-model="form.title" class="input" maxlength="80" required placeholder="Short and direct" />
      </label>
      <label class="field"
        ><span>Instructions · {{ form.message.length }}/280</span>
        <textarea
          v-model="form.message"
          class="input"
          maxlength="280"
          required
          rows="4"
          placeholder="What should people do right now?"
        />
      </label>
      <button class="btn btn--chrome btn--block" :disabled="!ready || busy">
        <Icon name="siren" size="18" /> {{ busy ? 'Sending…' : 'Send alert & start roll call' }}
      </button>
    </form>

    <aside class="preview" aria-label="Preview on a student's phone">
      <span class="eyebrow">Lock-screen preview</span>
      <div class="phone">
        <div class="notch" />
        <p class="time mono">{{ new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }}</p>
        <div class="notif glass">
          <div class="row"><span class="appicon" /><span class="mono tiny muted">SAFECAMPUS · now</span></div>
          <b>{{ form.title || 'Your headline' }}</b>
          <p>{{ form.message || 'Your instructions appear here.' }}</p>
        </div>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.compose {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 18px;
  align-items: start;
}
h1 {
  font-size: 52px;
}
.tight {
  gap: 8px;
}
.tpl {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.tpl .on {
  background: var(--ink);
  color: var(--paper);
}
.sev {
  border: 0;
  padding: 0;
  margin: 0;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.sev legend {
  margin-bottom: 8px;
}
.opt {
  flex: 1;
  min-width: 90px;
  text-align: center;
  padding: 12px 10px;
  border: 1.5px solid var(--rule);
  border-radius: var(--r-sm);
  cursor: pointer;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font: 600 13px var(--body);
  color: var(--text);
  background: color-mix(in srgb, var(--f) 30%, var(--paper));
  transition: transform 0.1s ease;
}
.opt:focus-within {
  outline: 2px solid var(--accent);
}
.opt.on {
  color: #121014;
  background: var(--f);
  border-color: #121014;
  box-shadow: 3px 3px 0 var(--rule);
  transform: translate(-1px, -1px);
}
.opt--critical {
  --f: var(--p-help);
}
.opt--critical.on {
  color: var(--on-help);
}
.opt--warning {
  --f: var(--p-handled);
}
.opt--info {
  --f: var(--p-info);
}
.preview {
  position: sticky;
  top: 18px;
  display: grid;
  gap: 10px;
}
.phone {
  height: 560px;
  border-radius: 44px;
  padding: 16px;
  color: #e9eef3;
  background: radial-gradient(120% 80% at 20% 0%, #5a2a14, #12161c 60%), #12161c;
  box-shadow:
    inset 0 0 0 7px #2a2f37,
    inset 0 0 0 9px #121014,
    var(--pop);
  display: grid;
  align-content: start;
  gap: 14px;
}
.notch {
  width: 96px;
  height: 24px;
  border-radius: 99px;
  background: #000;
  margin: 4px auto 0;
}
.time {
  text-align: center;
  font-size: 56px;
  font-weight: 500;
  letter-spacing: -0.04em;
  margin: 18px 0 20px;
}
.notif {
  padding: 12px 14px;
  border-radius: 18px;
  display: grid;
  gap: 4px;
  font-size: 14px;
}
.notif p {
  color: #cfd8e1;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.appicon {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  background: #0b0f14;
  border: 3px solid var(--safe);
}
.tiny {
  font-size: 10px;
}
@media (max-width: 980px) {
  .compose {
    grid-template-columns: 1fr;
  }
  .preview {
    position: static;
  }
}
</style>
