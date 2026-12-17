# SafeCampus

[![CI](https://github.com/Harshiya07/safecampus/actions/workflows/ci.yml/badge.svg)](https://github.com/Harshiya07/safecampus/actions/workflows/ci.yml)
![Vue 3](https://img.shields.io/badge/Vue-3-42b883?logo=vue.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Pinia](https://img.shields.io/badge/state-Pinia-f7d336)
![PWA](https://img.shields.io/badge/PWA-installable-5a0fc8)
![Vercel](https://img.shields.io/badge/deployed_on-Vercel-000?logo=vercel)
[![Android APK](https://github.com/Harshiya07/safecampus/actions/workflows/android.yml/badge.svg)](https://github.com/Harshiya07/safecampus/releases/tag/apk-latest)

**Campus emergency alerts with a one-tap safety check-in, and a live roll call for the security desk.**

When something happens on campus (a fire, a lockdown, flooding, a drill), security sends an alert. Every student's phone gets a push notification. Each student taps **I'm safe** or **I need help**, and the control room watches the numbers fill in on a live map.

|                  |                                                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------------------------------- |
| **Live app**     | https://safecampus-omega.vercel.app                                                                             |
| **Control room** | https://safecampus-omega.vercel.app/#/admin (demo passcode `safecampus-demo`)                                   |
| **Android app**  | [Download the latest APK](https://github.com/Harshiya07/safecampus/releases/download/apk-latest/safecampus.apk) |

> Built after reading about Veoci, whose platform runs emergency operations, business continuity and incident response for 400+ organizations, including 150+ airports. SafeCampus is a small, focused take on one of those workflows: **mass notification + accountability**.

## New in v2

- **Thapar-only sign-in.** Students and faculty sign in with their `@thapar.edu` email and a 6-digit code sent through Gmail SMTP (or [Brevo](https://www.brevo.com/)). Codes are stored only as an HMAC, expire in 10 minutes, allow 5 attempts and are rate-limited (one per 30 s, five per hour). The session is an HMAC-signed token, and every student endpoint checks that the device belongs to the signed-in user.
- **Location is always with security.** While signed in, the phone shares its location with the control room (every minute in the web app, every 5 minutes from the Android background service, every 30 s during an alert you haven't answered). A banner at the top of the student app says so at all times.
- **No answer? Security still finds you.** During a live alert, people who haven't answered appear as **amber pins** on the control-room map with how long ago they were located, and get an **"Are you safe?" reminder every 45 seconds** until they answer.
- **Native Android app** (Capacitor, same Vue code) with a background safety service:
  - a full-screen **red emergency screen over the lock screen**, with alarm sound and vibration, for critical and warning alerts
  - **I'm safe / I need help** buttons on the lock screen and in the notification, so you can answer without unlocking
  - reminders, location sharing and "All clear" even when the app is closed
- **Instant SOS confirmation.** It uses the location already shared instead of waiting for a fresh GPS fix.
- **Glass dropdowns and lists everywhere**, replacing the browser's default select menu.

## Screenshots

Two themes, switched with the sun/moon button: **retro pastel** (default) and **dark**.

| Sign in                                               | Live alert                                        | Help request                                                | Help sent                                                 |
| ----------------------------------------------------- | ------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------- |
| ![Sign in](docs/screenshots/0-sign-in.jpg)            | ![Alert](docs/screenshots/3-alert.jpg)            | ![Help sheet](docs/screenshots/4-help-sheet.jpg)            | ![Help sent](docs/screenshots/5-help-sent.jpg)            |
| ![Sign in, dark](docs/screenshots/0-sign-in-dark.jpg) | ![Alert, dark](docs/screenshots/3-alert-dark.jpg) | ![Help sheet, dark](docs/screenshots/4-help-sheet-dark.jpg) | ![Help sent, dark](docs/screenshots/5-help-sent-dark.jpg) |

![Control room: live roll call, map and help queue](docs/screenshots/6-control-room.jpg)

![Control room, dark theme](docs/screenshots/6-control-room-dark.jpg)

------------------------------------------ | -------------------------------------- | ------------------------------------------------ | ---------------------------------------------- |
| ![Sign in](docs/screenshots/0-sign-in.jpg) | ![Alert](docs/screenshots/3-alert.jpg) | ![Help sheet](docs/screenshots/4-help-sheet.jpg) | ![Help sent](docs/screenshots/5-help-sent.jpg) |

![Control room: live roll call, map and help queue](docs/screenshots/6-control-room.jpg)

------------------------------------------------ | -------------------------------------- | ------------------------------------------------ | ---------------------------------------------- |
| ![Onboarding](docs/screenshots/1-onboarding.jpg) | ![Alert](docs/screenshots/3-alert.jpg) | ![Help sheet](docs/screenshots/4-help-sheet.jpg) | ![Help sent](docs/screenshots/5-help-sent.jpg) |

---

## What it does

### Student app (`/`)

|                          |                                                                                                                                                                                                          |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **20-second onboarding** | Name, roll number, hostel/block. Stored against an anonymous device ID; no password.                                                                                                                     |
| **Live alert ticket**    | Severity stripe, zone, time. Alerts aimed at another building aren't shown.                                                                                                                              |
| **One-tap check-in**     | _I'm safe_ / _I need help_. GPS location is attached **only at the moment you answer**. You can change your answer.                                                                                      |
| **Help request**         | A note plus an optional camera photo, compressed on the device to about 100 KB before upload.                                                                                                            |
| **Hold-to-SOS**          | A press-and-hold button (1.6 s, so it can't be triggered by accident in a pocket). Sends name, building and live location even when no alert is active. Also works from the keyboard (hold Space/Enter). |
| **Offline outbox**       | No signal? The check-in is saved locally and sent automatically on the next sync.                                                                                                                        |
| **Push notifications**   | Web Push (VAPID) through a service worker: alerts arrive on the lock screen with the app closed. Critical alerts stay on screen until dismissed.                                                         |

### Control room (`/#/admin`)

|                             |                                                                                                                                |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Compose**                 | Six templates (Fire, Earthquake, Lockdown, Medical, Weather, Drill), severity, target zone, and a live lock-screen preview.    |
| **Live tracker**            | Safe / Need help / No response / % accounted for, a stopwatch since the alert went out, and a status bar. Refreshes every 4 s. |
| **Campus map**              | Leaflet map with a pin per check-in; help and SOS pins pulse. _Locate_ flies the map to a person.                              |
| **Help queue**              | Help requests + SOS presses, newest first, with note, photo and _Mark handled_.                                                |
| **By building / roll call** | Per-building breakdown plus a searchable, filterable list of every student.                                                    |
| **All clear**               | Resolves the alert and pushes an "All clear" notification.                                                                     |
| **History**                 | Past alerts with response counts and how long each stayed open.                                                                |
| **Demo tools**              | Adds 48 fake students (about 70% respond) so the tracker looks realistic in a demo.                                            |

---

## Stack

| Layer   | Tech                                                                                       | Why                                                  |
| ------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| UI      | **Vue 3** (Composition API, `<script setup>`) + **TypeScript**                             | Same stack as the Veoci web platform                 |
| State   | **Pinia** (setup stores)                                                                   | `student`, `admin`, `toast` stores                   |
| Routing | **Vue Router**, hash history                                                               | Works on any static host and inside a native WebView |
| Build   | **Vite** + **vite-plugin-pwa** (injectManifest)                                            | Custom service worker for push + offline app shell   |
| Map     | **Leaflet** + OpenStreetMap tiles (darkened with a CSS filter, no API key)                 |                                                      |
| API     | **Vercel serverless functions** (`/api/*.ts`)                                              | No server to manage; same repo                       |
| DB      | **Postgres**: Neon in production, **PGlite** (Postgres compiled to WASM) in memory locally | The same SQL runs in both                            |
| Push    | **web-push** (VAPID)                                                                       | Standard Web Push; no Firebase lock-in               |
| Tests   | **Vitest**                                                                                 | Accountability maths in `src/lib/tracker.ts`         |

No UI kit: every component (SOS button, stat tiles, alert ticket, map, sheets) is hand-built on a small CSS design system.

### Design: pastel neumorphism, light and dark

A soft-UI system (`src/styles/base.css`) where panels are pushed _out_ of the surface and inputs are pressed _into_ it; buttons press in when tapped. Two themes, switched with the sun/moon button and remembered per device:

- **Retro pastel** (default): a warm cream surface with soft coral, peach, butter, sage, dusty-blue and lavender, and big retro circles and faint rings behind the panels.
- **Dark**: a charcoal neumorphic surface with purple accents, concentric rings and a dark map.

Colour always means something: sage = safe, coral = needs help / SOS, peach = handled by security but not yet confirmed safe, butter = no reply, blue = info. All colours are theme tokens, so components never hard-code either theme. The **SOS button keeps the original dark glass card** in both themes, so the one control that must never be missed looks different from everything else. During a critical alert the surface warms to coral/red with a pulsing edge. Type: Manrope (UI), IBM Plex Mono (data). Respects `prefers-reduced-motion`.

## Architecture

```
 Student phone (PWA)                         Control room (browser)
 ┌─────────────────────────┐                 ┌──────────────────────────┐
 │ Vue + Pinia             │                 │ Vue + Pinia + Leaflet    │
 │  ├ polls /api/alerts 5s │                 │  └ polls /api/tracker 4s │
 │  ├ outbox (localStorage)│                 └────────────┬─────────────┘
 │  └ service worker ◄─────┼── Web Push ──┐               │
 └──────────┬──────────────┘              │               │
            │ fetch                       │               │
            ▼                             │               ▼
 ┌──────────────────────────────────────────────────────────────────┐
 │ Vercel functions: health · devices · alerts · checkins · tracker · push │
 │   route() helper: method routing, CORS, validation, error format │
 └──────────────────────────────┬───────────────────────────────────┘
                                ▼
                  Postgres (Neon)  ·  PGlite locally
     devices · alerts · checkins (one per student per alert) · push_subs
```

**Design decisions worth talking about**

- **One check-in per student per alert** is enforced in the database with a partial unique index `(alert_id, device_id) WHERE alert_id IS NOT NULL`. Changing your answer is an upsert, not a new row. SOS rows have `alert_id = NULL`, so a student can raise as many as they need.
- **The server returns raw rows; the client computes the summaries.** `summarize()` is a pure, unit-tested function: scope = everyone in the alert's zone, plus anyone outside it who answered anyway.
- **Polling instead of WebSockets.** Serverless functions can't hold sockets open. 4–5 s polling plus push for the urgent part is simple and reliable at campus scale.
- **Device features degrade gracefully:** no GPS → check-in still sends; no push support → in-app notification; no network → outbox.
- **Photos are compressed on the device** (canvas → JPEG, max 900 px) and never included in list responses; they load only when opened.

---

## CI/CD

```
 git push / pull request
        │
        ├─► GitHub Actions: CI (.github/workflows/ci.yml)
        │     ESLint (0 warnings) → Prettier check → vue-tsc type-check → Vitest → production build
        │
        └─► Vercel Git integration
              ├─ pull request → preview deployment with its own URL
              └─ main         → production deployment
                       │
                       └─► GitHub Actions: post-deploy smoke test (.github/workflows/smoke.yml)
                             waits until /api/health reports this commit as live, then checks:
                             app shell · API + Postgres healthy · public alerts endpoint ·
                             admin endpoints reject a bad passcode · service worker published
```

Run the same checks locally with `npm run ci`.

## Run it locally

```bash
npm install
npm run dev          # app + API on http://localhost:5173, in-memory Postgres
npm test             # unit tests
npm run lint         # ESLint
npm run ci           # everything CI runs
npm run build        # type-check + production build
```

Student app: `http://localhost:5173` · Control room: `http://localhost:5173/#/admin` (passcode `safecampus-demo`).

To test on your phone, open the dev server's network URL. Geolocation and push need HTTPS, so use the deployed URL for those.

## Deploy (Vercel)

1. `npx vercel` (first time: links the project).
2. In the Vercel dashboard → **Storage** → create a **Neon Postgres** database and connect it to the project. This sets `DATABASE_URL`.
3. Add these environment variables (Settings → Environment Variables):
   - `ADMIN_PASSCODE`: your control-room passcode
   - `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`: from `npm run vapid`
   - `VAPID_SUBJECT`: `mailto:you@example.com`
   - `SESSION_SECRET`: a long random string (`openssl rand -base64 48`)
   - `SMTP_USER` and `SMTP_PASS`: a Google account and an [app password](https://myaccount.google.com/apppasswords). Recommended, because Thapar's Google-hosted inboxes accept mail sent through Google's own servers. Or, as a fallback:
   - `BREVO_API_KEY` and `BREVO_SENDER_EMAIL`: from Brevo → SMTP & API → API keys; the sender address must be verified in Brevo → Senders
4. `npx vercel --prod`

## Android app

The `android/` folder is a Capacitor project that wraps the same Vue build. The native code lives in `android/app/src/main/java/com/harshiya/safecampus/`:

| File                  | What it does                                                                                                               |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `SafetyPlugin.java`   | JS ↔ native bridge (`Safety.start/stop/status` in `src/lib/native.ts`); asks for the notification and location permissions |
| `SafetyService.java`  | Foreground service: polls `/api/me`, raises the alarm, reminds every 45 s, shares location, posts "All clear"              |
| `AlarmActivity.java`  | The red full-screen emergency screen, shown over the lock screen with alarm sound and vibration                            |
| `ActionReceiver.java` | "I'm safe" / "I need help" buttons on the notification                                                                     |

Build it yourself (needs JDK 21 and the Android SDK):

```bash
VITE_API_BASE=https://safecampus-omega.vercel.app npx vite build
npx cap sync android
cd android && ./gradlew assembleDebug   # → app/build/outputs/apk/debug/app-debug.apk
```

CI (`.github/workflows/android.yml`) does the same on every push and publishes the result as the **Latest APK** release. The APK is signed with a demo key committed to the repo, so each new build installs over the previous one. A Play Store release would use a private key.

Without `DATABASE_URL` the API falls back to an in-memory database: fine for a quick look, but data resets whenever the function cold-starts.

## Demo script (2 minutes)

1. On your phone, open the site → register → **Allow** notifications → _Add to Home Screen_.
2. On a laptop, open `/#/admin` → **Add 48 demo students**.
3. **New alert → Fire → Send.** The phone buzzes with the app closed.
4. On the phone, tap **I need help**, add a note and a photo. On the laptop, the pin pulses on the map and the request appears in the help queue.
5. Click **Locate** → **Photo** → **Handled** → **All clear**.

## Project layout

```
api/            serverless endpoints (+ _lib: db, http helpers, push)
shared/         campus config shared by client and API (buildings, coordinates)
src/
  components/   SosButton, AlertTicket, CampusMap, StatTile, Icon, Toaster
  stores/       Pinia: student, admin, toast
  lib/          api client, offline outbox, device features, tracker maths (+ tests)
  views/        student/ and admin/ screens
  sw.ts         service worker: precache + push + notification click
dev/            Vite plugin that runs /api functions during `npm run dev`
```

## Limitations / next steps

- Admin auth is a single shared passcode. A real deployment would use per-user accounts and roles.
- Sign-in proves the user owns a `@thapar.edu` inbox; production would use the university's SSO.
- The Android service polls every 15–30 s instead of using Firebase Cloud Messaging. That avoids a Firebase project, but Android's Doze mode can delay polling on a phone left idle for a long time. FCM high-priority messages would be the production fix.
- Building coordinates are approximate (`shared/campus.ts`).
- Possible next steps: FCM push for the Android app, SMS fallback for students without data, drill analytics (time to 90% accounted for).
