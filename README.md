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

## Highlights

- **Thapar-only sign-in.** Students and faculty sign in with their `@thapar.edu` email and a 6-digit code sent through Gmail SMTP (or [Brevo](https://www.brevo.com/)). Codes are stored only as an HMAC, expire in 10 minutes, allow 5 attempts and are rate-limited (one per 30 s, five per hour). The session is an HMAC-signed token, and every student endpoint checks that the device belongs to the signed-in user.
- **Location is always with security.** While signed in, the phone shares its location with the control room (every minute in the web app, every 5 minutes from the Android background service, every 30 s during an alert you haven't answered). A banner at the top of the student app says so at all times.
- **Everyone on the map, coloured by condition.** The control-room map always shows every registered student at their phone's latest location: **green** safe, **red** needs help / SOS, **orange** handled, **yellow** no reply, **blue** not in the alert's zone. Phones keep sharing location every minute during an alert, even after answering. Someone whose phone gave no location is shown at their hostel / block with a dashed outline.
- **No answer? Security still finds you.** People who haven't answered are located every 30 seconds and get an **"Are you safe?" reminder every 45 seconds** until they answer.
- **Native Android app** (Capacitor, same Vue code) with a background safety service:
  - a full-screen **red emergency screen over the lock screen**, with alarm sound and vibration, for critical and warning alerts
  - **I'm safe / I need help** buttons on the lock screen and in the notification, so you can answer without unlocking
  - reminders, location sharing and "All clear" even when the app is closed
- **SOS means unsafe, instantly.** Pressing SOS during a live alert automatically marks the person as **needing help** (even if they had tapped "I'm safe"), so they turn red in the numbers, the roll call, the help queue and on the map. Confirmation is instant: it uses the location already shared instead of waiting for a fresh GPS fix.
- **Glass dropdowns and lists everywhere**, replacing the browser's default select menu.

## What it does

### Student app (`/`)

|                          |                                                                                                                                                                                                                                                             |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **20-second onboarding** | Name, roll number, hostel/block. Stored against an anonymous device ID; no password.                                                                                                                                                                        |
| **Live alert ticket**    | Severity stripe, zone, time. Alerts aimed at another building aren't shown.                                                                                                                                                                                 |
| **One-tap check-in**     | _I'm safe_ / _I need help_. GPS location is attached **only at the moment you answer**. You can change your answer.                                                                                                                                         |
| **Help request**         | A note plus an optional camera photo, compressed on the device to about 100 KB before upload.                                                                                                                                                               |
| **Hold-to-SOS**          | A press-and-hold button (1.6 s, so it can't be triggered by accident in a pocket). Sends name, building and live location even when no alert is active; during an alert it also marks you as needing help. Also works from the keyboard (hold Space/Enter). |
| **Offline outbox**       | No signal? The check-in is saved locally and sent automatically on the next sync.                                                                                                                                                                           |
| **Push notifications**   | Web Push (VAPID) through a service worker: alerts arrive on the lock screen with the app closed. Critical alerts stay on screen until dismissed.                                                                                                            |

### Control room (`/#/admin`)

|                             |                                                                                                                                                       |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Compose**                 | Six templates (Fire, Earthquake, Lockdown, Medical, Weather, Drill), severity, target zone, and a live lock-screen preview.                           |
| **Live tracker**            | Safe / Need help / No response / % accounted for, a stopwatch since the alert went out, and a status bar. Refreshes every 4 s.                        |
| **Campus map**              | Every student as one dot coloured by status, with a key and counts; help and SOS pins pulse. _Locate_ flies the map to a person.                      |
| **Help queue**              | Help requests + SOS presses (one entry per person), newest first, with note, photo and _Mark handled_.                                                |
| **By building / roll call** | Per-building breakdown plus a searchable, filterable list of every student.                                                                           |
| **All clear**               | Resolves the alert and pushes an "All clear" notification.                                                                                            |
| **History**                 | Past alerts with response counts and how long each stayed open.                                                                                       |
| **Demo tools**              | Adds 47 demo students, each on the map (most safe, a few needing help or handled, the rest not yet replied) so the tracker looks realistic in a demo. |

---

## Stack

| Layer   | Tech                                                                                       | Why                                                  |
| ------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| UI      | **Vue 3** (Composition API, `<script setup>`) + **TypeScript**                             | Same stack as the Veoci web platform                 |
| State   | **Pinia** (setup stores)                                                                   | `student`, `admin`, `toast` stores                   |
| Routing | **Vue Router**, hash history                                                               | Works on any static host and inside a native WebView |
| Build   | **Vite** + **vite-plugin-pwa** (injectManifest)                                            | Custom service worker for push + offline app shell   |
| Map     | **Leaflet** + OpenStreetMap tiles (tinted with a CSS filter, no API key)                   |                                                      |
| API     | **Vercel serverless functions** (`/api/*.ts`)                                              | No server to manage; same repo                       |
| DB      | **Postgres**: Neon in production, **PGlite** (Postgres compiled to WASM) in memory locally | The same SQL runs in both                            |
| Push    | **web-push** (VAPID)                                                                       | Standard Web Push; no Firebase lock-in               |
| Tests   | **Vitest**                                                                                 | Accountability maths in `src/lib/tracker.ts`         |

No UI kit: every component (SOS button, stat tiles, alert ticket, map, sheets) is hand-built on a small CSS design system.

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

- **One check-in per student per alert** is enforced in the database with a partial unique index `(alert_id, device_id) WHERE alert_id IS NOT NULL`. Changing your answer is an upsert, not a new row. SOS rows have `alert_id = NULL`, so a student can raise as many as they need; during a live alert an SOS also upserts the student's check-in for that alert to `help`, and marking either one handled handles both.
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

## Demo script (2 minutes)

1. On your phone, open the site → register → **Allow** notifications → _Add to Home Screen_.
2. On a laptop, open `/#/admin` → **Add 47 demo students**.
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
