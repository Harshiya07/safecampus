<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import Icon from '@/components/Icon.vue'
import SosButton from '@/components/SosButton.vue'
import ThemeToggle from '@/components/ThemeToggle.vue'
import AlertTicket from '@/components/AlertTicket.vue'
import Onboarding from './Onboarding.vue'
import SignIn from './SignIn.vue'
import { isNative, Safety } from '@/lib/native'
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

const confirming = ref(false)
async function confirmSafe() {
  confirming.value = true
  try {
    await s.confirmSafe()
    toast.ok('Thanks — security knows you’re safe')
  } catch (e) {
    toast.err(e instanceof Error ? e.message : 'Could not send — try again')
  } finally {
    confirming.value = false
  }
}

async function fireSos(note?: string) {
  // Confirm immediately; the request goes out in the background
  toast.ok('SOS sent — security has your location')
  try {
    await s.sos(note)
    if (s.lastSos?.queued) toast.show('No signal — SOS saved, it sends the moment you’re back online', 'info')
  } catch (e) {
    toast.err(e instanceof Error ? `SOS failed: ${e.message}` : 'SOS failed — call campus security')
  }
}
</script>

<template>
  <div class="page" :class="{ alarm: s.current?.severity === 'critical' }">
    <header class="top">
      <div class="brand">
        <span class="mark" aria-hidden="true">✳</span>
        <div>
          <strong>SafeCampus</strong>
          <span class="eyebrow">{{ CAMPUS.name }}</span>
        </div>
      </div>
      <div class="row">
        <span class="chip" :class="s.online ? 'chip--safe chip--live' : 'chip--warning'" :title="syncLabel">
          {{ s.online ? 'live' : 'offline' }}
        </span>
        <ThemeToggle />
      </div>
    </header>

    <SignIn v-if="!s.user" />
    <Onboarding v-else-if="!s.profile || editing" @done="editing = false" />

    <main v-if="s.user && s.profile && !editing" class="stack">
      <!-- Location sharing, always visible while signed in -->
      <div
        class="locbar mirror"
        :class="s.location === 'granted' || isNative ? 'locbar--on tinted tone-safe' : 'locbar--off tinted tone-warn'"
        role="status"
      >
        <Icon name="pin" size="16" />
        <span v-if="s.location === 'granted' || isNative" class="grow"
          >Your location is shared with campus security<template v-if="s.lastLocationAt">
            · updated {{ timeAgo(s.lastLocationAt, now) }}</template
          ></span
        >
        <span v-else-if="s.location === 'denied'" class="grow"
          >Location is blocked — security can’t find you in an emergency. Allow it in your browser’s site
          settings.</span
        >
        <span v-else class="grow">Allow location so security can find you in an emergency.</span>
        <button
          v-if="s.location === 'prompt' || s.location === 'unknown'"
          class="btn btn--sm"
          @click="s.shareLocation()"
        >
          Allow
        </button>
      </div>

      <div class="spread hello">
        <p>
          Hi <b>{{ s.profile.name.split(' ')[0] }}</b> <span class="muted">· {{ s.profile.building }}</span>
        </p>
        <span class="row">
          <button class="link mono" @click="editing = true">edit</button>
          <button class="link mono" @click="s.signOut()">sign out</button>
        </span>
      </div>

      <!-- Security reached me: confirm I'm safe so they can close the case -->
      <section
        v-if="s.rescue"
        class="mirror pad stack rescue tinted tone-handled"
        role="alert"
        aria-labelledby="rescue"
      >
        <h3 id="rescue">Are you safe now?</h3>
        <p class="muted">
          Security marked your {{ s.rescue.status === 'sos' ? 'SOS' : 'help request' }} as handled. Tap below once
          you’re safe. We’ll keep reminding you every 45 seconds until you do.
        </p>
        <div class="row wrap">
          <button class="btn btn--safe grow" :disabled="confirming" @click="confirmSafe">
            {{ confirming ? 'Sending…' : 'I’m safe' }}
          </button>
          <button
            class="btn btn--help"
            :disabled="confirming"
            @click="fireSos('Still need help after security arrived')"
          >
            I still need help
          </button>
        </div>
      </section>

      <!-- Active alert -->
      <template v-if="s.current">
        <AlertTicket :alert="s.current" />

        <section v-if="!s.myCheckin" class="mirror pad stack tinted tone-plum" aria-labelledby="ask">
          <div class="slash"><span>Check-in / required</span><span>01 tap</span></div>
          <h3 id="ask">Are you okay?</h3>
          <div class="answers">
            <button class="answer answer--safe" :disabled="busy" @click="answer('safe')">
              <span class="answer__tag mono">01 / safe</span><span>I’m<br />safe</span><Icon name="check" size="26" />
            </button>
            <button class="answer answer--help" :disabled="busy" @click="helpOpen = true">
              <span class="answer__tag mono">02 / help</span><span>I need<br />help</span
              ><Icon name="lifebuoy" size="26" />
            </button>
          </div>
          <p class="mono tiny" :class="s.sharingLocation || isNative ? 'sharing' : 'muted'">
            <Icon name="pin" size="12" />
            Until you answer, your location is shared with campus security automatically, and you’ll be reminded every
            45 seconds.
          </p>
        </section>

        <section
          v-else
          class="mirror pad status"
          :class="[
            `status--${s.myCheckin.status}`,
            s.myCheckin.status === 'safe' ? 'tinted tone-safe' : 'tinted tone-help'
          ]"
        >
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
      <section v-else class="mirror pad calm tinted tone-safe">
        <div class="slash">
          <span>Status / all clear</span><span>{{ clock(new Date(now).toISOString()) }}</span>
        </div>
        <h2>All clear<br />on campus.</h2>
        <p class="muted">
          No active alerts for {{ s.profile.building }}. Keep this app installed — if something happens, you’ll get a
          notification and a one-tap check-in.
        </p>
      </section>

      <!-- Android: background protection status -->
      <section v-if="isNative && s.protection" class="mirror pad row notify tinted tone-warn">
        <Icon name="bell" size="22" />
        <div class="grow">
          <template v-if="!s.protection.notifications || !s.protection.location">
            <b>Protection needs permissions</b>
            <p class="muted tiny">
              Allow {{ !s.protection.notifications ? 'notifications' : '' }}
              {{ !s.protection.notifications && !s.protection.location ? 'and' : '' }}
              {{ !s.protection.location ? 'location' : '' }} so alerts reach you when the app is closed.
            </p>
          </template>
          <template v-else-if="!s.protection.fullScreen">
            <b>Allow full-screen alerts</b>
            <p class="muted tiny">Lets the red emergency screen appear over your lock screen.</p>
          </template>
          <template v-else>
            <b>Protection on</b>
            <p class="muted tiny">Alerts, the lock-screen alarm and reminders work even when the app is closed.</p>
          </template>
        </div>
        <button
          v-if="!s.protection.notifications || !s.protection.location"
          class="btn btn--sm btn--chrome"
          @click="Safety.openAppSettings()"
        >
          Settings
        </button>
        <button
          v-else-if="!s.protection.fullScreen"
          class="btn btn--sm btn--chrome"
          @click="Safety.openFullScreenSettings()"
        >
          Allow
        </button>
      </section>

      <!-- Web: notifications -->
      <section
        v-if="!isNative && s.push !== 'subscribed' && s.push !== 'granted'"
        class="mirror pad row notify tinted tone-warn"
      >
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
      <section class="sos-zone glass pad">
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
  gap: 14px;
}
.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 12px;
  border-bottom: 1.5px solid var(--rule);
}
.brand {
  display: flex;
  gap: 12px;
  align-items: center;
}
.brand strong {
  display: block;
  font: 700 22px/1 var(--display);
  font-stretch: 85%;
  text-transform: uppercase;
  letter-spacing: -0.01em;
  margin-bottom: 4px;
}
.mark {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--p-accent);
  color: #121014;
  border: 1.5px solid var(--ink);
  font-size: 24px;
  line-height: 1;
}
/* during a critical alert the page is red: loose text turns cream */
.alarm > .top,
.alarm .hello,
.alarm .foot {
  --text: #fff6ec;
  --muted: rgba(255, 246, 236, 0.78);
  --rule: #fff6ec;
  --ink: #fff6ec;
  --paper: #121014;
  color: var(--text);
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
  text-underline-offset: 3px;
  cursor: pointer;
}
h3 {
  font-size: 26px;
  text-transform: uppercase;
}
.answers {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.answer {
  min-height: 150px;
  padding: 12px 14px;
  border-radius: var(--r);
  border: 1.5px solid #121014;
  cursor: pointer;
  display: grid;
  grid-template-rows: auto 1fr auto;
  align-items: end;
  justify-items: start;
  text-align: left;
  gap: 8px;
  font: 700 26px/0.95 var(--display);
  font-stretch: 85%;
  text-transform: uppercase;
  background: var(--f);
  color: var(--f-on);
  transition:
    transform 0.1s ease,
    box-shadow 0.1s ease;
}
.answer:hover {
  box-shadow: 4px 4px 0 #121014;
  transform: translate(-2px, -2px);
}
.answer:active {
  box-shadow: none;
  transform: translate(1px, 1px);
}
.answer__tag {
  align-self: start;
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.answer svg {
  justify-self: end;
  margin-top: -30px;
}
.answer--safe {
  --f: var(--p-safe);
  --f-on: var(--on-safe);
}
.answer--help {
  --f: var(--p-help);
  --f-on: var(--on-help);
}
.tiny {
  font-size: 12px;
}
.status {
  display: grid;
  gap: 14px;
}
.status h3 {
  font-size: 24px;
}
.badge {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  flex: none;
  border: 1.5px solid currentColor;
}
.calm h2 {
  font-size: 46px;
  margin: 18px 0 12px;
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
  font-size: 24px;
}
.sent {
  color: #ff8a80;
}
.sharing {
  color: var(--text);
}
.locbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 14px;
  font-size: 13px;
}
.foot {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--muted);
  padding: 10px 2px 0;
  border-top: 1.5px solid var(--rule);
  text-transform: uppercase;
  letter-spacing: 0.08em;
}
.foot .warn {
  color: var(--warn);
}
.foot a {
  color: var(--text);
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
