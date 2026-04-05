# Spec: Expo Native App (native/)

---

## Architecture

Standard Expo managed workflow. React Native with Expo SDK. Connects to the same Django REST API as the web app.

---

## Key Screens

| Screen | Tab | Purpose |
|--------|-----|---------|
| War Room (Home) | Home | The Now Card, top 3 priorities, mood check-in, quick capture FAB |
| Tasks | Tasks | Task list, villain health bars, filters by job/tag/status |
| Focus | Focus | Timer, villain selection, distraction log, session report |
| People | People | Contact list, relationship strength indicators, interaction log |
| Metrics | Metrics | Dashboard, gamification, streaks, EF debt score |

The chat companion is a FAB (floating action button) visible on every screen. Tapping it opens a bottom sheet for text or voice input.

---

## Voice Input

Expo Speech module for on-device speech recognition (quick captures). For longer or more nuanced input, record audio via Expo AV, upload to Django, and transcribe server-side via Whisper API.

See `specs/speech-to-text.md` for full details.

---

## Location

Expo Location, opt-in only. Background location is NOT needed — only foreground location when the app is open, used to auto-tag entries as home/work/other based on geofence proximity. Raw coordinates stay on-device; only the label (home/work/other) gets sent to the API.

---

## Notifications

Expo Notifications for push. Firebase Cloud Messaging (Android) and APNs (iOS) as transport. Django's notification system schedules and sends push payloads via the Expo push service.

Every notification has action buttons: Snooze / Done / Reschedule. Tapping a notification deep-links to the relevant screen.

---

## Offline Behaviour

For MVP, the app requires connectivity. Offline mode (local SQLite queue that syncs when back online) is a Phase 3 feature. Don't build it now.

---

## Build and Deploy

Expo EAS Build for both iOS and Android. No ejecting from managed workflow unless a native module absolutely requires it (unlikely for MVP). Updates via Expo OTA updates for JS-only changes.
