<script setup lang="ts">
/** Thapar-only sign-in: email → 6-digit code sent by Brevo → session. */
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { api } from '@/lib/api'
import type { Session } from '@/lib/session'
import { useStudent } from '@/stores/student'

const student = useStudent()
const DOMAIN = 'thapar.edu'

const step = ref<'email' | 'code'>('email')
const email = ref('')
const code = ref('')
const busy = ref(false)
const error = ref('')
const devCode = ref('')
const wait = ref(0)
const codeInput = ref<HTMLInputElement>()
let timer: number | undefined

const valid = computed(() => /^[^\s@]+@thapar\.edu$/i.test(email.value.trim()))

async function sendCode() {
  if (!valid.value) {
    error.value = `Use your @${DOMAIN} email address.`
    return
  }
  busy.value = true
  error.value = ''
  try {
    const r = await api<{ sent: boolean; devCode?: string }>('/api/auth', {
      method: 'POST',
      body: { email: email.value.trim() }
    })
    devCode.value = r.devCode ?? ''
    step.value = 'code'
    startCountdown()
    await nextTick()
    codeInput.value?.focus()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not send the code'
  } finally {
    busy.value = false
  }
}

async function verify() {
  if (code.value.length !== 6) return
  busy.value = true
  error.value = ''
  try {
    const s = await api<Session>('/api/auth', { method: 'POST', body: { email: email.value.trim(), code: code.value } })
    student.signIn(s)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not verify the code'
    code.value = ''
  } finally {
    busy.value = false
  }
}

function onCode(e: Event) {
  code.value = (e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 6)
  if (code.value.length === 6) verify()
}

function startCountdown() {
  wait.value = 30
  clearInterval(timer)
  timer = window.setInterval(() => {
    if (--wait.value <= 0) clearInterval(timer)
  }, 1000)
}
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <section class="signin stack">
    <div class="intro stack">
      <span class="eyebrow">Thapar Institute · Patiala</span>
      <h1>When something happens on campus, you tap once and we know <span class="accent">you’re okay.</span></h1>
      <p class="muted">Sign in with your Thapar email. We’ll send you a 6-digit code.</p>
    </div>

    <form v-if="step === 'email'" class="mirror pad stack" @submit.prevent="sendCode">
      <label class="field"
        ><span>Thapar email</span>
        <input
          v-model.trim="email"
          class="input"
          type="email"
          inputmode="email"
          autocomplete="email"
          required
          :placeholder="`yourname@${DOMAIN}`"
        />
      </label>
      <button class="btn btn--chrome btn--block" :disabled="busy">{{ busy ? 'Sending…' : 'Send code' }}</button>
      <p class="mono muted tiny">Only @{{ DOMAIN }} accounts — students and faculty.</p>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
    </form>

    <form v-else class="mirror pad stack" @submit.prevent="verify">
      <p class="muted">
        Code sent to <b class="mono">{{ email }}</b>. Check spam if it isn’t there in a minute.
      </p>
      <label class="field"
        ><span>6-digit code</span>
        <input
          ref="codeInput"
          :value="code"
          class="input mono otp"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="6"
          required
          placeholder="••••••"
          aria-describedby="otp-help"
          @input="onCode"
        />
      </label>
      <p v-if="devCode" id="otp-help" class="mono tiny dev">Local dev — no email sent. Code: {{ devCode }}</p>
      <button class="btn btn--chrome btn--block" :disabled="busy || code.length !== 6">
        {{ busy ? 'Checking…' : 'Sign in' }}
      </button>
      <div class="spread">
        <button type="button" class="link mono" @click="((step = 'email'), (error = ''), (code = ''))">
          ← change email
        </button>
        <button type="button" class="link mono" :disabled="wait > 0 || busy" @click="sendCode">
          {{ wait > 0 ? `resend in ${wait}s` : 'resend code' }}
        </button>
      </div>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
    </form>
  </section>
</template>

<style scoped>
.signin {
  gap: 22px;
  padding-top: 8px;
}
h1 {
  font-size: clamp(28px, 7.5vw, 40px);
  font-weight: 800;
}
.tiny {
  font-size: 12px;
}
.otp {
  font-size: 28px;
  letter-spacing: 0.45em;
  text-align: center;
}
.dev {
  color: var(--warn);
}
.link {
  background: none;
  border: 0;
  color: var(--muted);
  font-size: 12px;
  text-decoration: underline;
  cursor: pointer;
}
.link:disabled {
  opacity: 0.5;
  cursor: default;
  text-decoration: none;
}
.err {
  color: var(--help);
  font-size: 14px;
}
</style>
