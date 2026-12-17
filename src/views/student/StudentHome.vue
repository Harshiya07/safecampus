<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import Icon from '@/components/Icon.vue'
import SosButton from '@/components/SosButton.vue'
import AlertTicket from '@/components/AlertTicket.vue'
import Onboarding from './Onboarding.vue'
import HelpSheet from './HelpSheet.vue'
import { useStudent } from '@/stores/student'
import { useToast } from '@/stores/toast'
import { clock, timeAgo } from '@/lib/format'
import { CAMPUS } from '../../../shared/campus'
import { useNow } from '@/lib/useNow'

const s = useStudent()
const toast = useToast()
const now = useNow(1000)
const helpOpen = ref(false)
const busy = ref(false)
const editing = ref(false)

onMounted(() => s.start())

const syncLabel = computed(() => {
  if (!s.online) return s.queued ? `Offline · ${s.queued} waiting to send` : 'Offline'
  return s.lastSync ? `Live · synced ${timeAgo(s.lastSync, now.value)}` : 'Connecting…'
})

async function answer(status: 'safe' | 'help', extra = {}) {
  busy.value = true
  try {
    await s.checkIn(status, extra)
    helpOpen.value = false
    const queued = s.myCheckin?.queued
    toast.show(
      queued
        ? 'No signal — saved, will send automatically'
        : status === 'safe'
          ? 'Marked safe. Thank you.'
          : 'Help request sent to security',
      queued ? 'info' : 'ok'
    )
  } catch (e) {
    toast.err(e instanceof Error ? e.message : 'Something went wrong')
  } finally {
    busy.value = false
  }
}

async function fireSos() {
  await s.sos()
  toast.show(
    s.lastSos?.queued ? 'SOS saved — will send the moment you have signal' : 'SOS sent with your location',
    s.lastSos?.queued ? 'info' : 'ok'
  )
}
</script>

<template>
  <div class="page" :class="{ alarm: s.current?.severity === 'critical' }">
    <header class="top">
      <div class="brand">
        <span class="mark" aria-hidden="true"><i /></span>
        <div>
          <strong>SafeCampus</strong>
          <span class="eyebrow">{{ CAMPUS.name }}</span>
        </div>
      </div>
      <span class="chip" :class="s.online ? 'chip--safe chip--live' : 'chip--warning'" :title="syncLabel">
        {{ s.online ? 'live' : 'offline' }}
      </span>
    </header>

    <Onboarding v-if="!s.profile || editing" @done="editing = false" />

    <main v-if="s.profile && !editing" class="stack">
      <div class="spread hello">
        <p>
          Hi <b>{{ s.profile.name.split(' ')[0] }}</b> <span class="muted">· {{ s.profile.building }}</span>
        </p>
        <button class="link mono" @click="editing = true">edit</button>
      </div>

      <!-- Active alert -->
      <template v-if="s.current">
        <AlertTicket :alert="s.current" />

        <section v-if="!s.myCheckin" class="mirror pad stack" aria-labelledby="ask">
          <h3 id="ask">Are you okay?</h3>
          <div class="answers">
            <button class="answer answer--safe" :disabled="busy" @click="answer('safe')">
              <Icon name="check" size="28" /><span>I’m safe</span>
            </button>
            <button class="answer answer--help" :disabled="busy" @click="helpOpen = true">
              <Icon name="lifebuoy" size="28" /><span>I need help</span>
            </button>
          </div>
          <p class="mono muted tiny">
            <Icon name="pin" size="12" /> Location is shared only with campus security, only when you answer.
          </p>
        </section>

        <section v-else class="mirror pad status" :class="`status--${s.myCheckin.status}`">
          <div class="row">
            <span class="badge" aria-hidden="true"
              ><Icon :name="s.myCheckin.status === 'safe' ? 'check' : 'lifebuoy'" size="26"
            /></span>
            <div>
              <h3>{{ s.myCheckin.status === 'safe' ? 'You’re marked safe' : 'Help is on the way' }}</h3>
              <p class="mono muted tiny">
                {{
                  s.myCheckin.queued
                    ? 'Waiting for signal — will send automatically'
                    : `Sent ${clock(s.myCheckin.updated_at)}`
                }}
                <template v-if="s.myCheckin.handled"> · seen by security</template>
              </p>
            </div>
          </div>
          <div class="row wrap">
            <button v-if="s.myCheckin.status === 'safe'" class="btn btn--sm" @click="helpOpen = true">
              Actually, I need help
            </button>
            <button v-else class="btn btn--sm" :disabled="busy" @click="answer('safe')">I’m safe now</button>
          </div>
        </section>
      </template>

      <!-- Calm state -->
      <section v-else class="mirror pad calm">
        <span class="eyebrow">Status</span>
        <h2>All clear on campus.</h2>
        <p class="muted">
          No active alerts for {{ s.profile.building }}. Keep this app installed — if something happens, you’ll get a
          notification and a one-tap check-in.
        </p>
      </section>

      <!-- Notifications -->
      <section v-if="s.push !== 'subscribed' && s.push !== 'granted'" class="mirror pad row notify">
        <Icon name="bell" size="22" />
        <div class="grow">
          <b>{{ s.push === 'denied' ? 'Notifications are blocked' : 'Turn on emergency alerts' }}</b>
          <p class="muted tiny">
            {{
              s.push === 'denied'
                ? 'Allow them in your browser’s site settings.'
                : s.push === 'unsupported'
                  ? 'On iPhone, add SafeCampus to your Home Screen first.'
                  : 'Get alerted even when the app is closed.'
            }}
          </p>
        </div>
        <button v-if="s.push === 'default'" class="btn btn--sm btn--chrome" @click="s.turnOnAlerts()">Allow</button>
      </section>

      <!-- SOS -->
      <section class="sos-zone mirror pad">
        <div class="stack">
          <span class="eyebrow">Personal emergency</span>
          <h3>Need help right now?</h3>
          <p class="muted tiny">
            Hold the button. Security gets your name, room and live location — even if there’s no alert.
          </p>
          <p v-if="s.lastSos" class="mono tiny sent">
            SOS {{ s.lastSos.queued ? 'queued' : 'sent' }} {{ timeAgo(s.lastSos.at, now) }}
          </p>
        </div>
        <SosButton @fire="fireSos" />
      </section>

      <footer class="foot mono">
        <span :class="{ warn: !s.online }"><Icon v-if="!s.online" name="offline" size="12" /> {{ syncLabel }}</span>
        <RouterLink to="/admin">Control room →</RouterLink>
      </footer>
    </main>

    <HelpSheet v-if="helpOpen" :busy="busy" @close="helpOpen = false" @send="answer('help', $event)" />
  </div>
</template>

<style scoped>
.page {
  max-width: 520px;
  margin: 0 auto;
  padding: calc(16px + env(safe-area-inset-top)) 16px 40px;
  display: grid;
  gap: 18px;
}
.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.brand {
  display: flex;
  gap: 12px;
  align-items: center;
}
.brand strong {
  display: block;
  font: 800 20px/1 var(--display);
  letter-spacing: -0.02em;
  margin-bottom: 4px;
}
.mark {
  width: 36px;
  height: 36px;
  border-radius: 11px;
  display: grid;
  place-items: center;
  background: linear-gradient(160deg, #1b2530, #0b0f14);
  border: 1px solid var(--edge);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25);
}
.mark i {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 3px solid var(--safe);
  box-shadow: 0 0 12px rgba(61, 220, 151, 0.5);
}
.hello p {
  font-size: 15px;
}
.link {
  background: none;
  border: 0;
  color: var(--muted);
  font-size: 12px;
  text-decoration: underline;
  cursor: pointer;
}
.answers {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.answer {
  min-height: 132px;
  border-radius: 20px;
  border: 1px solid var(--edge);
  cursor: pointer;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 10px;
  font: 700 18px/1 var(--display);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.3);
  transition: transform 0.12s ease;
}
.answer:active {
  transform: scale(0.97);
}
.answer--safe {
  background: linear-gradient(160deg, rgba(61, 220, 151, 0.38), rgba(61, 220, 151, 0.08));
  color: #d9fff0;
}
.answer--help {
  background: linear-gradient(160deg, rgba(255, 90, 78, 0.4), rgba(255, 90, 78, 0.08));
  color: #ffe1de;
}
.tiny {
  font-size: 12px;
}
.status {
  display: grid;
  gap: 14px;
}
.status h3 {
  font-size: 22px;
}
.badge {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  flex: none;
}
.status--safe .badge {
  background: rgba(61, 220, 151, 0.2);
  color: var(--safe);
}
.status--help .badge {
  background: rgba(255, 90, 78, 0.2);
  color: var(--help);
}
.calm h2 {
  font-size: 30px;
  margin: 10px 0 8px;
}
.notify {
  align-items: center;
}
.grow {
  flex: 1;
}
.sos-zone {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  align-items: center;
}
.sos-zone h3 {
  font-size: 20px;
}
.sent {
  color: var(--help);
}
.foot {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--faint);
  padding: 0 4px;
}
.foot .warn {
  color: var(--warn);
}
.foot a {
  color: var(--muted);
  text-decoration: none;
}
@media (max-width: 380px) {
  .sos-zone {
    grid-template-columns: 1fr;
    justify-items: center;
    text-align: center;
  }
}
</style>
