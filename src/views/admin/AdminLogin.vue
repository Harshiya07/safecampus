<script setup lang="ts">
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAdmin } from '@/stores/admin'

const admin = useAdmin()
const router = useRouter()
const route = useRoute()
const code = ref('')
const error = ref('')
const busy = ref(false)

async function submit() {
  busy.value = true
  error.value = ''
  try {
    await admin.login(code.value)
    router.replace((route.query.next as string) || '/admin')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Login failed'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="wrap">
    <form class="mirror pad stack card" @submit.prevent="submit">
      <span class="eyebrow">SafeCampus · control room</span>
      <h1>Security desk sign-in</h1>
      <label class="field"
        ><span>Passcode</span>
        <input v-model="code" type="password" class="input mono" required autocomplete="current-password" autofocus />
      </label>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <button class="btn btn--chrome btn--block" :disabled="busy">
        {{ busy ? 'Checking…' : 'Enter control room' }}
      </button>
      <p class="muted mono hint">Demo passcode: <b>safecampus-demo</b></p>
      <RouterLink to="/" class="muted mono hint">← student app</RouterLink>
    </form>
  </div>
</template>

<style scoped>
.wrap {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 20px;
}
.card {
  width: min(100%, 400px);
}
h1 {
  font-size: 44px;
}
.err {
  color: var(--help);
  font-size: 14px;
}
.hint {
  font-size: 12px;
  text-decoration: none;
}
</style>
