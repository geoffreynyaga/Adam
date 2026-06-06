# Today's Tasks Widget (iOS)

Status: implemented; device gallery verification remains.

## Goal

Show today's top 5 tasks with priority color + boss flag on:

1. Home screen widget (small portrait summary, medium = 3 rows, large = 5 rows)
2. Lock screen accessory widget (count + next task title)

iOS first. Android is a separate later effort (Glance/RemoteViews, no lock screen equivalent).

## Reality checks (do not skip)

- A widget is native SwiftUI + WidgetKit. No JS runs in it.
- The widget process cannot call Django (no auth token, restricted network). It only reads
  a cached JSON file the RN app last wrote into a shared App Group container.
  Consequence: if the user never opens the app, the widget goes stale. Accepted for v1.
- Refresh is not realtime. RN calls `WidgetCenter.reloadAllTimelines()` after writing.
  WidgetKit also self-refreshes on its own budget (tens of minutes).
- "Severity" does not exist in the model. It is `priority: 1..5`. Also have
  `isBossOfDay` (boss flag) and `contextColorHex` (per-job color). Widget colors by priority,
  marks boss with a star/accent.
- Lock screen accessory widgets are tiny and tint-limited by Apple. They get a count plus
  one short line, NOT a 5-row list. The list lives on the home screen large widget only.

## Known config

- Expo SDK 55, iOS deploymentTarget 16.0 (lock screen needs iOS 16+, OK).
- Bundle id: `com.geoffreynyaga.adam`. Team id: `3UNQD8PJPM` (enrolled).
- App Group to create: `group.com.geoffreynyaga.adam`.
- Precedent for native Swift via committed-files config plugin:
  `plugins/withVoiceNoteAppIntent.js` + `plugins/voicenote/*.swift` and an RN bridge
  `VoiceCaptureBridge`. The widget data-writer reuses this bridge pattern.

## Architecture

```
Django  /api/tasks/?status=active
   │
RN app (on foreground / on task change)
   │  take top 5 by priority, map to compact JSON
   ▼
App Group  group.com.geoffreynyaga.adam   (UserDefaults suite or shared file)
   │
   ▼
Widget extension (SwiftUI, WidgetKit)
   ├─ systemSmall   -> portrait summary: top task + count
   ├─ systemLarge   -> 5 rows: priority dot + title + boss star
   ├─ systemMedium  -> 3 rows
   └─ accessory*    -> "N due" + next task title (lock screen)
```

## Build approach: @bacons/apple-targets

Chosen over hand-rolling an Xcode extension target. The lib handles the extension target,
entitlements, App Group, and codesign plumbing. We still write all SwiftUI ourselves.

### Steps

1. Add dep: `pnpm add -D @bacons/apple-targets` (in NATIVE/).
2. Add plugin to `app.json` plugins array with `appleTeamId: "3UNQD8PJPM"`.
3. Add App Group entitlement to the MAIN app (so RN can write):
   `group.com.geoffreynyaga.adam`.
4. Create committed widget target dir, e.g. `targets/widget/`:
   - `expo-target.config.js` (type: widget, entitlements -> app group)
   - `index.swift` (the `@main` Widget + TimelineProvider + SwiftUI views)
   - `Info.plist`, `widget.entitlements`
5. SwiftUI:
   - Codable struct matching the JSON written by RN.
   - TimelineProvider reads the App Group container, builds one entry.
   - Views for `.systemSmall`, `.systemMedium`, `.systemLarge`, and accessory families.
   - Priority -> color map. Keep it readable, no clever abstractions.
6. RN data-writer (reuse VoiceCaptureBridge pattern):
   - Swift method `writeWidgetData(_ json: String)` ->
     `UserDefaults(suiteName: "group.com.geoffreynyaga.adam")?.set(...)` then
     `WidgetCenter.shared.reloadAllTimelines()`.
   - JS calls it after task fetch and after any task create/update/complete.
7. Pick top 5: sort active tasks by `priority` desc (1 = highest? confirm direction),
   boss first, write compact rows `{ id, title, priority, isBoss, colorHex }`.
8. `npx expo prebuild --clean` then `expo run:ios` to test. Add widget from gallery.

## Resolved decisions

- Priority direction: 1 is highest. Ramp from `src/app/(tabs)/tasks.tsx`:
  `priority <= 2` -> high red `#DC2626`, `== 3` -> medium, `>= 4` -> low. Reuse same
  hex values in SwiftUI. Sort ascending, take top 5.
- Task set: DUE TODAY ONLY. Filter `deadline == today`, then sort by priority.
  Widget will be empty on days with no deadlines set -> needs a clean empty state
  ("Nothing due today"). User accepted this tradeoff over "top active".

## Still open (non-blocking, defer)

- Device/gallery verification that `native:///tasks` opens the Tasks tab from widget taps on iOS 16/17.

## Out of scope (v1)

- Android widget.
- Background data refresh when app is closed.
- Interactive widget buttons (complete a task from the widget) - iOS 17 AppIntent widgets,
  possible later given you already use AppIntents.
