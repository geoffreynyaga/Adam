# Expo Rollout Steps

Source: rewritten from [`../expo-plan.md`](../expo-plan.md) into an execution-first numbered plan.

## 1. Lock the product rules
1. Remove the Inbox tab from bottom navigation.
2. Move notifications behind the Home header bell.
3. Surface pending captures as a compact Home row instead of a tab.
4. Move stale items to the top of the Tasks screen.
5. Ship only two briefings: morning at 7:00am and evening at 8:00pm.
6. Remove Focus from the product for v1: no tab, no modal, no FAB entry, no Focus CTA.
7. Keep Calendar as read-only sync from native calendar to Django.
8. Feed the day’s calendar into the daily briefing context.
9. Hardcode working hours for v1 as 10:00am to 7:00pm.
10. Keep Finance open for v1 with no PIN, Face ID, or fingerprint gate.
11. Avoid tinted card backgrounds and left-border accents.
12. Express tone with typography, emblem, spacing, and minimal motion instead of color fills.
13. Keep the app as a snapshot tool, not an always-open command center.

## 2. Lock the app structure
1. Use four tabs only: Home, Tasks, Calendar, Finance.
2. Remove Inbox from tabs completely.
3. Do not introduce People or Metrics in v1.
4. Use the Home header for bell and settings entry points.
5. Keep the FAB limited to creation flows that still matter in v1.

## 3. Fix the design system before feature work
1. Audit [`src/constants/theme.ts`](./src/constants/theme.ts) against the design language.
2. Align the accent color to one final value and use it consistently.
3. Keep white surfaces and neutral backgrounds as the default visual field.
4. Add the streak pill to the header.
5. Ship the squiggle underline as the single signature motion pattern.
6. Add Comic Neue as a dump-mode typography toggle in Settings.
7. Standardize empty-state copy so it stays calm and kind.

## 4. Build the technical foundation
1. Add auth and token storage utilities for Expo.
2. Add a global API client using the Django base URL from Expo config.
3. Add React Query setup for server state.
4. Add a lightweight haptics utility.
5. Add a single settings toggle for haptics on or off.
6. Confirm `GET /api/accounts/me/` works on a fresh install.

## 5. Rebuild Home as the daily snapshot [done 2026-04-23]
1. Replace the current hero with a Pulse card driven by daily briefing content.
2. Put greeting, date, streak pill, bell, and settings at the top.
3. Show the Pulse card first.
4. Show Up Next beneath it with only the next two or three tasks.
5. Show Today’s Schedule beneath tasks with at most three events.
6. Show a stale-items nudge only when stale tasks exist.
7. Show pending captures only when review is needed.
8. Keep the page fast to scan in under 10 seconds.

## 6. Rework Tasks into the main execution view [done 2026-04-23]
1. Put stale tasks at the top.
2. Show today’s tasks next.
3. Show upcoming tasks in a compact table-like list.
4. Keep completed items at the bottom with strike-through treatment.
5. Add task completion animation:
   1. Strike-through animates left to right.
   2. Check state fades in.
   3. Boss-level completions get the squiggle underline treatment.
6. Trigger success haptics on task completion only.
7. Support job-context coloring later in the phase where settings data exists.

## 7. Rebuild the mobile forms from the web product [done 2026-04-23]
1. Copy field definitions, validation rules, and payload shapes from `ui/src`.
2. Do not port the existing web JSX directly.
3. Rebuild the Task creation flow in React Native using the server payload shape from `NewTaskPanel.tsx`.
4. Rebuild the Finance transaction flow in React Native using the server payload shape from `NewTransactionPanel.tsx`.
5. Keep the mobile forms simpler visually than web, but keep the same data contract.

## 8. Integrate Tasks with Django [done 2026-04-23]
1. Replace task mocks with real `/api/tasks/` calls.
2. Fetch active, stale, and completed tasks from the API.
3. Support create, update, and complete flows.
4. Keep task rendering optimized for short sessions and low friction.
5. Confirm task creation and completion work end to end against live data.

## 9. Rework Finance after the task loop is stable
1. Replace Finance mocks with `/api/finance/*` data.
2. Keep Finance as a first-class tab.
3. Refine the pressure card styling without tinted background shortcuts.
4. Re-layout budgets for faster scanning.
5. Keep the tab read-write but visually calm.
6. Defer security gating to a later version.

## 10. Add Settings
1. Add a Settings screen from the Home header.
2. Include profile basics like display name.
3. Include dump-mode typography toggle.
4. Include haptics toggle.
5. Include job-context setup.
6. Include finance configuration sections:
   1. Income sources
   2. Commitments
   3. Envelopes
   4. Social contexts
   5. General finance preferences

## 11. Add Calendar sync as read-only
1. Add onboarding permission flow for calendar access.
2. Let the user select the primary native calendar.
3. Read events from the device using `expo-calendar`.
4. Push event data to Django.
5. Keep sync one-way only for v1.
6. Remove the week tab if it adds clutter.
7. Remove Calendar FAB actions that imply event authoring if the screen stays read-only.
8. Auto-sync on tab focus.
9. Confirm native calendar events appear in the app and persist to the server.

## 12. Add notifications and briefings
1. Add `expo-notifications`.
2. Request notification permission during onboarding.
3. Register device tokens as needed.
4. Schedule or fetch the two briefing notifications.
5. Wire the Pulse content pipeline to Home.
6. Add a Notifications screen opened from the bell icon.
7. Keep midday and late-night notifications out of v1.

## 13. Add the polish layer
1. Add the streak pill to the Home header if not already shipped earlier.
2. Add the squiggle underline animation in the limited places defined by the design system.
3. Add the minimal haptic set:
   1. Task completion
   2. Fresh Pulse arrival
4. Add the boss-task completion treatment.
5. Add the “daily quota met” ribbon for rare milestone moments.
6. Avoid confetti and high-noise celebration patterns.

## 14. Add onboarding
1. Sign in.
2. Ask for calendar permission.
3. Ask for notification permission.
4. Let the user pick a primary calendar.
5. Optionally let the user set job context on step three.
6. Keep onboarding skippable where safe.

## 15. Ship in phases
1. Phase 0: foundations
   1. Auth
   2. API client
   3. React Query
   4. typography
   5. haptics utility
2. Phase 1: Home, Tasks, task form, transaction form, streak pill
3. Phase 2: Finance and Settings
4. Phase 3: Calendar sync
5. Phase 4: Notifications and briefings
6. Phase 5: polish only

## 16. Definition of done per phase
1. Phase 0 is done when account fetch works on a fresh install.
2. Phase 1 is done when a task can be created, rendered, and completed against Django data.
3. Phase 2 is done when finance values and settings are live.
4. Phase 3 is done when native calendar events sync into the app and database.
5. Phase 4 is done when a morning briefing notification lands and opens fresh Pulse content.
6. Phase 5 is done when the product feels materially better but introduces no new core workflows.
