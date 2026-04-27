# Expo (NATIVE/) Rollout Plan - Daily Driver

Author: plan response to `media/notes/.../Expo/prompt.md`.
Scope: a phased, opinionated implementation plan for the Expo app that becomes your daily driver.
Cross-ref: `claude/product/ui/design-language.md`, `claude/product/ui/mobile.md`, `claude/product/features/daily-briefings.md`, `claude/product/features/notifications.md`, `claude/product/features/ai-input-capture.md`, `claude/agents/tool-calls.md`, `ui/src/api/*`.

---

## Decisions locked (from your annotations)

| # | Decision |
|---|---|
| 0.1 | Kill the Inbox tab. Notifications → bell. Pending captures → row on Home. Stale → top of Tasks. |
| 0.2 | Two briefings only: morning (7am) + evening (8pm). No midday, no night. |
| 0.3 | Kill Focus everywhere - no tab, no modal, no FAB entry. |
| 0.4 | Calendar is read-only sync (native → Django). Day's calendar is fed to the LLM as daily-brief context. Working hours hardcoded 10:00-19:00 for v1. Attended-meeting → daily-log is v2. |
| 0.5 | No background tints. Tone via emblem + squiggle + typography only. |
| 0.6 | Forms: copy the field list and server payload shape; rewrite the JSX in RN. |
| 0.7 | No PIN / Face ID gate on Finance for v1. |
| 1.1 | Haptics: only on task completion and on fresh-Pulse arrival (detected via AsyncStorage diff). |
| 1.2 | Ship the squiggle underline as the one signature motion. |
| 1.3 | Ship the streak pill. |
| 1.4 | No Now Card. App is a snapshot tool, not an all-day-open tool. |

Open questions deferred to later passes: see §15.

---

## 0. Before we build anything - pushback and open questions

These are the things I will *not* just "yes" on. Decide these first or the plan drifts.

### 0.1 The Inbox tab is a naming problem, not a design problem
You said "I need to know why we have inbox that also shows tasks." You are right to be annoyed. Reading `NATIVE/src/app/(tabs)/inbox.tsx` + `data/mock.ts`, the "Inbox" is three things jammed together: (1) captures pending review from the AI pipeline (see `claude/product/features/ai-input-capture.md`), (2) unread notifications, (3) stale follow-ups. That is three different mental models in one tab and your working memory hates that.

My recommendation: **kill the Inbox tab as a tab**. Replace it with:
- A **Notifications** screen opened from the bell icon in the Home header (you already have the bell).
- **Pending captures** surface inside Home as a tight "Review captures (3)" row under the hero, not a tab.
- **Stale items** move to the top of the Tasks tab (you already asked for this).

> Agreed

Counter-argument I want you to weigh: an Inbox tab gives you a single place to "clear things out." If that ritual matters to you, keep it, but rename it "Review" and scope it to *only* pending AI captures awaiting confirm/discard. Do not mix it with notifications.

**Question for you:** kill the tab, or rename it "Review" and scope it to AI captures only?

> Kill tab

### 0.2 Four briefings a day is probably too many
You wrote 9am / 1pm / 6pm / 10pm. `claude/product/features/daily-briefings.md` says 6:45am (morning) and 7:45pm (evening). `context-evolution.md` models ~$23/month at current cadence.

- 4 briefings/day ≈ 120 LLM calls/month just for briefings. Not catastrophic, but it doubles the daily-briefing cost line.
- More importantly: **notification fatigue**. Your own doc says adaptive frequency kills things with <30% engagement. Four "here is your day" messages at fixed times is exactly the thing a week-2-you will start swiping away.

My recommendation: start with **morning (7am) + evening (8pm)**, same as the web spec. Add a **midday drift-check** (silent-ish; only fires if no activity in 3h) and an **end-of-workday (6pm) context-switch ping** that is conditional on job-context balance (did you touch both Job A and Job B today?). That gives you up to 4 pings but only 2 are unconditional.

**Question:** start with 2 unconditional + 2 conditional, or do you genuinely want 4 fixed briefings?

> Go with two

### 0.3 There is no Focus tab in your Expo bootstrap
`claude/product/ui/mobile.md` lists Home / Tasks / Focus / People / Metrics. Your current Expo tabs are Home / Tasks / Inbox / Calendar / Finance. You dropped Focus, People, Metrics and added Inbox, Calendar, Finance.

Finance absolutely earns a tab - you explicitly scoped that. Calendar is debatable but fine. But **you asked me to remove the "Enter Focus Mode" button from Tasks**, which means Focus has no entry point anywhere. That is a regression.

My recommendation:
- Keep Home / Tasks / Calendar / Finance as tabs (4 is healthier than 5 on a phone - bigger tap targets, less overwhelm).
- **Focus lives as a modal screen launched from (a) the FAB, (b) a small "Start focus" chip on the Home hero when you have a "Now" task, and (c) long-press any task row.** No dedicated tab.
- People and Metrics are not v1. Skip them.

**Question:** agreed on 4 tabs + Focus-as-modal? Or do you want to keep People/Metrics as navigable screens (e.g., via a "More" menu)?

> Kill focus tab.

### 0.4 Calendar integration: your prompt mentions a lot but hides a hard question
You wrote "get the day's or week's meetings from the calendar integration and save them to db. there is an api in the ui/src dir but i do not think its compatible."

You are right - `ui/src/api/calendar.api.ts` expects an **uploaded ICS file** (see `ImportBatch.uploaded_file_name`). That is a desktop-first flow. On iOS/Android you want **expo-calendar** reading the user's native calendar(s) and pushing event deltas to Django.

This is a whole protocol, not a toggle. See §8 below. Main question: **are we OK with read-only sync from native calendar → Django, or do you want 2-way (edit an event in the app, write back to native calendar)?** I strongly recommend read-only for v1 - 2-way is a rabbit hole (recurrence rules, exceptions, conflict resolution) and you don't need it.

**Question:** 1-way (native → Django) for v1? Yes/no.

> Read only. I will then later log the atended meetings to the daily log. We should also potentially feed the day's calendar to the LLM (daily broef) so that it has context of free time and tasks for they day for a better advise. I should for now hardocede that I satrt my day at 10 and finish at 7pm.


### 0.5 You said "very dynamic styling based on tone/mood/success/danger... no generic background gradients. use svgs if needed. this is the soul of the app."
Good instinct. But this is exactly where scope explodes. Three honest observations:

1. Your design language doc (`claude/product/ui/design-language.md`) is strict about "no tinted card backgrounds, no colored left borders, one accent (orange), white surfaces only." The "soul" you are describing (mood/success/danger-driven skinning) partially contradicts that.
2. Your own saved feedback memory says: *never use left-border accent colors or tinted card backgrounds on cards*. That is exactly what most "dynamic tone" designs devolve into.
3. What actually delivers the emotional hit on ADHD brains is **motion, micro-interactions, and typography weight shifts** - not color palettes. A card that *breathes* (subtle 2s scale loop) says "alive" without tinting. A number that counts up from 0 says "progress." A hand-drawn SVG squiggle under a key phrase says "someone cares."

My recommendation: **express tone through (a) typography, (b) an SVG "emblem" in the corner of the hero card that changes with state, (c) a single typographic treatment on one key phrase per briefing (underline squiggle, highlight, Fraunces display).** No background tints, no gradients. See §5.1 for the concrete spec.

**Question:** do you accept this constraint, or do you explicitly want to override the "no tinted backgrounds" rule for the hero only?

> AGree with your recommended

### 0.6 "ui/src forms are React web, not RN"
Just flagging: `NewTaskPanel.tsx` is 628 lines of Tailwind + framer-motion + `@tanstack/react-query` + HTML inputs. "Copy from ui/src" means *copy the field list, validation, and submit payload shape* - the rendering is a full rewrite in RN primitives. I will call that out in each section where you asked for a copy.

> I want you to copy the foeds and server data strucrue payload required.

### 0.7 PIN gate on Finance?
`ui/src/pages/Finance/PinGate.tsx` exists. The Expo finance tab has none. Your prompt did not mention it. Do you want the PIN gate on mobile? I would say yes (you open your phone in public more than your laptop), using `expo-local-authentication` (Face ID / fingerprint).

**Question:** add Face ID / fingerprint gate on the Finance tab? If yes, v1 or v2?

> No for now

---

## 1. Design gaps I want to close (the "senior Figma designer" part)

Things you did not ask for but that will make the app actually addictive for an ADHD brain. Grouped from highest impact down.

### 1.1 Haptics - minimal set (locked)
Per your call: start small. Two triggers only, via `expo-haptics`:

| Event | Haptic |
|---|---|
| Task marked complete | `Haptics.notificationAsync(Success)` |
| Boss task complete | `Haptics.notificationAsync(Success)` + 120ms later `impactAsync(Heavy)` (double-pulse) |
| New Pulse detected on Home mount | `Haptics.impactAsync(Light)` (one tiny tap, once per arrival) |

Detection for the Pulse haptic: store the last-seen `generated_at` of the Pulse in AsyncStorage. On Home mount (or tab-focus), fetch `/api/intelligence/pulse/current/`, compare `generated_at` to the stored value inside a `useEffect`, and fire the haptic + mark-as-seen if it is newer. No haptic on tab-focus if it has already been seen.

```ts
// pseudocode - inside HomeScreen
useEffect(() => {
 (async () => {
 const lastSeen = await storage.get('pulseSeenAt');
 if (pulse && pulse.generated_at !== lastSeen) {
 Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
 await storage.set('pulseSeenAt', pulse.generated_at);
 }
 })();
}, [pulse?.generated_at]);
```

No haptics on button taps, FAB, swipes, or errors in v1. Add a single settings toggle "Haptics on/off" but no tiered granularity.

### 1.2 One single "hero motion" that defines the app
Pick one signature animation that shows up in ≤3 places. It becomes the app's fingerprint. Proposal: **the squiggle underline** from your design language (`Caveat` font + hand-drawn SVG path) draws itself over a key word when a section loads - using Reanimated's `useSharedValue` with `Skia` or a clipPath mask over an SVG.

Where it appears:
- Under one word in the morning hero briefing title.
- Under the task title when you complete a task (draws, then the task strikes through).
- Under your streak number on the home header.

Nowhere else. Scarcity is the point.

> Agreed, Thanks!!!

### 1.3 Streak visibility (you already have this in the design spec, not in the bootstrap)
Nothing on the current Home shows a streak. Per `claude/product/ui/design-language.md` §Layout Principles. Add a tiny streak pill next to the greeting: ` 7` (if you allow an emoji here per the design language - it is decorative, not copy). If no emoji, a hand-drawn SVG flame in orange, 14×14.

> Implement

### 1.4 Home structure (Now Card dropped)
You vetoed the Now Card - the app is a snapshot tool for short check-ins, not a place you sit for hours. Fair. The Pulse card carries the "one thing that matters right now" message in its copy instead.

Home structure (top to bottom):
1. Greeting + date + streak pill + gear + bell
2. **Pulse card** - the briefing accordion (§5.1)
3. **Up Next** - 2-3 compact task rows
4. **Today's schedule** - max 3 events from calendar
5. **Stale nudge** - one-line row, only if stale count > 0
6. Pending captures chip (only if there are AI captures awaiting review)

### 1.5 Completion animation (you asked "surprise me")
Don't ship confetti. It's an anti-pattern for ADHD - too much, every time, loses meaning. Instead:

- Default task: strike-through animates left-to-right over 220ms + small green check fades in over the priority dot + haptic Success.
- Boss task: strike-through + check + the **squiggle underline** draws under the title + haptic double-pulse + a single-line text slides in below for 2s: `"Boss defeated."` then fades out.
- 10th completion of the day: discrete "Daily quota met" ribbon at the bottom of Home, visible until 10pm. No modal, no fullscreen.
- Every Friday at 8pm, a weekly summary screen (optional tap). Not automatic.

The rule: **celebration scales with rarity, not frequency**. Everyday wins get small haptics. Rare wins get one unique, memorable treatment each.

### 1.6 "Dump mode" (Comic Neue) typography toggle
The design language says you can toggle Inter ↔ Comic Neue app-wide. Your bootstrap has Inter only. Ship the toggle in Settings. It is a literal ADHD accommodation - Comic Neue lowers perfectionism when capturing.

### 1.7 Empty states have to be kind
`EmptyState.tsx` exists in NATIVE/components/ui - great. But audit copy everywhere. "No tasks" is fine. "No stale items - nice" is better. "All caught up. This is rare. Enjoy it." is the ceiling.

### 1.8 Onboarding (you will install this on a fresh phone, please don't forget)
First launch: sign in → grant calendar permission → grant notification permission → pick primary calendar → (optional) pick job-context for this calendar. Three screens, full-bleed, skippable on step 3.

---

## 2. Phased rollout

Phases are ordered so each phase leaves the app usable. Do not merge multi-phase PRs.

### Phase 0 - Foundations (no visible feature work)
- Auth + token storage utilities (§3)
- Global API client with token + base URL from `expo-constants` (§3)
- React Query setup (`@tanstack/react-query`)
- Haptics utility + settings toggle
- Typography: add Plus Jakarta Sans (task titles) and Comic Neue (dump mode) to `expo-font` load
- Design-token audit of `constants/theme.ts` against `claude/product/ui/design-language.md` (note: accent mismatch - theme has `#F97316`, design language specifies `#EA580C`; pick one and align)

Ship criterion: `GET /api/accounts/me/` works with a real token from a fresh install.

### Phase 1 - Home hero, Tasks list, AI capture (core daily-driver loop)
- [done 2026-04-23] Replace Home hero with the AI Pulse accordion (§5). No Now Card.
- FAB reorder (`Add task` first, remove `Capture note`, `Add event`, and `Start focus`) (§7)
- [done 2026-04-23] Tasks screen: stale at top, upcoming as table, today's completed at bottom struck through, completion animation (§6)
- [done 2026-04-23] Add Task form (RN rewrite of `NewTaskPanel.tsx` - fields + payload copied, JSX rewritten) (§7)
- [done 2026-04-23] Add Transaction form (RN rewrite of `NewTransactionPanel.tsx`) (§7)
- [done 2026-04-23] Wire Tasks to `/api/tasks/` from `ui/src/api/tasks.api.ts`
- Streak pill in header (§1.3)

Ship criterion: you can capture a task, see it in the list, complete it with the animation, all against real Django data.

### Phase 2 - Finance + Settings
- Finance tab: swap dummy data for `/api/finance/*` (§9)
- Pressure card re-skin (see §9.3)
- Budgets card: 2-column re-layout (§9.4)
- Settings screen accessible from Home header (gear icon) (§10)
- Finance settings drawer re-implemented as a nested stack in Settings (income sources, commitments, envelopes, social contexts, general) (§10.2)
- Job-context matching on task dot colors (§6.4)

Ship criterion: finance numbers are live; settings works for name change + job contexts + basic finance config.

### Phase 3 - Calendar
- Onboarding calendar picker (one-time) (§8.1)
- `expo-calendar` → Django sync job (§8.2)
- Agenda view with selected-date event list (§8.3)
- Remove Week tab, remove FAB on Calendar tab
- Auto-sync on tab focus

Ship criterion: today's native-calendar events show up in-app and are persisted server-side.

### Phase 4 - Notifications + Briefings
- `expo-notifications` setup (permissions, push token, local scheduling) (§11)
- Django Celery tasks for briefings (§11.2)
- "Pulse" content pipeline wired to Home hero (§5.1)
- Notifications screen (from bell icon) (§11.3)

Ship criterion: you get a morning briefing notification, tap it, land on Home with fresh Pulse content.

### Phase 5 - Polish, haptics, animations, streaks
- Haptic tier pass
- Squiggle underline component
- Completion animation hardening
- Streak pill in header
- Dump-mode toggle
- PIN/Face ID gate on Finance (if you say yes to §0.7)

Nothing in Phase 5 is new functionality. It is the layer that turns "useful" into "addictive."

---

## 3. Auth + storage utilities (Phase 0)

### 3.1 Django changes

You already have `TokenAuthentication` enabled (`ADAM/settings/base.py`). You need a login endpoint that returns a token and optionally registers an `expo_push_token`.

```python
# accounts/api/views.py (additions, pseudocode)

class LoginAPIView(APIView):
 permission_classes = [] # public

 def post(self, request):
 email = request.data.get('email')
 password = request.data.get('password')
 user = authenticate(request, username=email, password=password)
 if not user:
 return Response({'detail': 'Invalid credentials'}, status=400)
 token, _ = Token.objects.get_or_create(user=user)
 push_token = request.data.get('expo_push_token')
 if push_token and user.expo_push_token != push_token:
 user.expo_push_token = push_token
 user.save(update_fields=['expo_push_token'])
 return Response({
 'token': token.key,
 'user': {
 'id': user.id, 'email': user.email,
 'first_name': user.first_name, 'last_name': user.last_name,
 },
 })

class LogoutAPIView(APIView):
 def post(self, request):
 Token.objects.filter(user=request.user).delete()
 request.user.expo_push_token = ''
 request.user.save(update_fields=['expo_push_token'])
 return Response(status=204)

class RegisterPushTokenAPIView(APIView):
 def post(self, request):
 token = request.data.get('expo_push_token', '').strip()
 request.user.expo_push_token = token
 request.user.save(update_fields=['expo_push_token'])
 return Response(status=204)
```

Wire in `accounts/api/urls.py` as `login/`, `logout/`, `push-token/`.

All other DRF views that the mobile app hits need to accept TokenAuthentication (they already do via global default) and must NOT require CSRF for token requests. CSRF only applies to SessionAuthentication.

### 3.2 Storage utility

`expo-secure-store` for sensitive (token), `AsyncStorage` for everything else. One thin module:

```ts
// NATIVE/src/lib/storage.ts (pseudocode)
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SECURE_KEYS = new Set(['userToken']);

export async function get(key: string): Promise<string | null> {
 return SECURE_KEYS.has(key)
 ? SecureStore.getItemAsync(key)
 : AsyncStorage.getItem(key);
}

export async function set(key: string, value: string): Promise<void> {
 return SECURE_KEYS.has(key)
 ? SecureStore.setItemAsync(key, value)
 : AsyncStorage.setItem(key, value);
}

export async function remove(key: string): Promise<void> {
 return SECURE_KEYS.has(key)
 ? SecureStore.deleteItemAsync(key)
 : AsyncStorage.removeItem(key);
}

// Typed helpers
export const storage = {
 getToken: () => get('userToken'),
 setToken: (v: string) => set('userToken', v),
 getEmail: () => get('userEmail'),
 setEmail: (v: string) => set('userEmail', v),
 getFirstName: () => get('userFirstName'),
 setFirstName: (v: string) => set('userFirstName', v),
 getPushToken: () => get('expoPushToken'),
 setPushToken: (v: string) => set('expoPushToken', v),
 clearAll: async () => {
 for (const k of ['userToken','userEmail','userFirstName','expoPushToken']) await remove(k);
 },
};
```

### 3.3 API client

Replace the approach in `ui/src/api/utils.ts` (which uses `react-cookies` + CSRF). Mobile has no cookies; it sends `Authorization: Token <key>`.

```ts
// NATIVE/src/lib/api.ts (pseudocode)
import Constants from 'expo-constants';
import { storage } from './storage';

const BASE_URL = Constants.expoConfig?.extra?.apiBaseUrl ?? 'https://adam.local';

async function request(path: string, init: RequestInit = {}) {
 const token = await storage.getToken();
 const res = await fetch(`${BASE_URL}${path}`, {
 ...init,
 headers: {
 'Content-Type': 'application/json',
 Accept: 'application/json',
 ...(token ? { Authorization: `Token ${token}` } : {}),
 ...(init.headers ?? {}),
 },
 });
 if (res.status === 401) {
 await storage.clearAll();
 // emit a global 'auth:expired' event; root navigator redirects to Login
 }
 if (!res.ok) {
 let body: any = null; try { body = await res.json(); } catch {}
 throw new ApiError(body?.detail ?? `Request failed (${res.status})`, res.status);
 }
 if (res.status === 204) return null;
 return res.json();
}

export const api = {
 get: (p: string) => request(p, { method: 'GET' }),
 post: (p: string, body: any) => request(p, { method: 'POST', body: JSON.stringify(body) }),
 patch: (p: string, body: any) => request(p, { method: 'PATCH', body: JSON.stringify(body) }),
 del: (p: string) => request(p, { method: 'DELETE' }),
};
```

Then **copy each `ui/src/api/*.api.ts` file verbatim** and replace the `import { get, post, patch, del } from './utils'` line with `import { api } from '@/lib/api'` - do a find/replace on `get(` → `api.get(` etc. All the `adaptTask` / types stay as-is.

Do NOT copy `ui/src/api/utils.ts`. That file is web-specific (cookies, CSRF).

### 3.4 Auth flow screens

`app/(auth)/_layout.tsx`, `app/(auth)/login.tsx`, `app/(auth)/register.tsx`. Root `_layout.tsx` decides: if `storage.getToken()` exists → `(tabs)`, else → `(auth)/login`.

Design: single input stack, large tap targets (56px), `#EA580C` CTA. Follow the design language strictly - no background gradients, white surface, one accent.

---

## 4. Reuse map - what to copy from `ui/src/` and what to ignore

| Need | Source | Copy as-is? | Notes |
|---|---|---|---|
| API calls (tasks) | `ui/src/api/tasks.api.ts` | Yes, swap `./utils` import | 99 lines, clean. |
| API calls (finance) | `ui/src/api/finance.api.ts` | Yes, swap import | 283 lines, most of what we need. |
| API calls (capture) | `ui/src/api/capture.api.ts` | Yes, swap import | Short and ready. |
| API calls (contexts, people, intelligence, integrations) | `ui/src/api/*.api.ts` | Yes, swap import | - |
| API calls (calendar) | `ui/src/api/calendar.api.ts` | **No** | Assumes ICS upload. Mobile needs new endpoints. |
| API calls (accounts) | `ui/src/api/accounts.api.ts` | Skim, mostly rewrite | Only 5 lines anyway. |
| New Task form | `ui/src/components/tasks/NewTaskPanel.tsx` | **Reference only** | Reuse: field list, validation rules, payload shape, react-query mutation. Rewrite: everything that touches DOM (628 LOC → ~300 LOC RN). |
| Edit Task form | `ui/src/components/tasks/EditTaskPanel.tsx` | Reference only | Same treatment. |
| Task Table | `ui/src/components/tasks/TaskTable.tsx` | Reference only | The row-tint rules (§6.2) are the gold. RN version uses FlatList. |
| New Transaction | `ui/src/pages/Finance/NewTransactionPanel.tsx` | Reference only | Copy the fields + submit payload. |
| Finance Settings | `ui/src/pages/Finance/settings/*` | Reference only | 5 tabs; we ship as a stack screen with the 5 sections. |
| Settings (general) | `ui/src/pages/Settings/*` | Reference only | Copy the "which settings to ship" list; rewrite the UI. |
| Inter-context transfer | `ui/src/pages/Finance/InterContextTransferPanel.tsx` | Reference only | v2, not v1. |
| CaptureInput | `ui/src/pages/Tasks/CaptureInput.tsx` + `ui/src/pages/Finance/FinanceCaptureInput.tsx` | Reference only | Copy the preview-then-confirm flow (this is critical). |
| PinGate | `ui/src/pages/Finance/PinGate.tsx` | Reference only | Port to `expo-local-authentication`. |

Rule of thumb: **logic copies, JSX does not**.

---

## 5. Home tab

### 5.1 The Pulse card (the "soul of the app" thing)

A briefing card, refreshed by a Django Celery task 2-4× a day. One card, one accent micro-treatment, no generic gradients.

**Structure:**
```
┌────────────────────────────────────────────────┐
│ PULSE · 1:17 PM │ ← labelCaps + time
│ │
│ Two tight hours before standup. │ ← hero title (h2)
│ The [KCAA memo] needs you most. │ ← squiggle underline on one phrase
│ │
│ Stale: 2 Completed today: 3 Balance: A 70% │ ← three stat chips, mono numerics
│ │
│ Expand · updated 1m ago │ ← accordion toggle (if body > 3 lines)
└────────────────────────────────────────────────┘
```

**State-driven emblem.** Top-right corner of the card has a 32×32 SVG that changes:

| State | Emblem | Why it signals the state without tinting |
|---|---|---|
| `calm` (no pressure items, no stale) | Small open circle | Emptiness = clarity |
| `momentum` (3+ completed today) | Three ascending bars, hand-drawn | Motion |
| `danger` (overdue or underPressure envelope) | Small triangle with dot | Warning, not alarm |
| `celebrate` (boss defeated in last 4h) | Tiny filled star | Rarity |

All emblems are the same 32×32 footprint, `stroke="#EA580C"` or filled gray - no background tint on the card itself.

**Expand behaviour.** If the AI output body is ≤3 lines, no chevron, nothing to expand. If it is longer, show chevron; tapping expands the full body inline (no modal). You explicitly asked for this.

**Celery generation.** Add to existing `generate_morning_briefing` / `generate_evening_debrief` tasks a tighter mobile shape:

```python
# claude/product/features/daily-briefings.md already defines the morning/evening tasks.
# Add compute_pulse:
@shared_task
def compute_pulse(moment: str):
 # moment in {'morning','midday','evening','night'}
 # Gathers: top task, stale count, completed-today count, job-context balance,
 # underPressure envelopes, emblem state.
 # Calls Claude ONLY for the title+body copy (small prompt, ~400 input tokens).
 # Stores: PulseSnapshot(moment, title, body, emblem_state, stats_json, generated_at)
 ...
```

New Django model `PulseSnapshot` + endpoint `GET /api/intelligence/pulse/current/` returns the latest.

### 5.2 Now Card

Single task card above the Pulse card. Full-width. 56px CTA. Replaces the current three-task preview in the hero.

Selection rule: the highest-priority non-stale non-completed task with the soonest deadline. Ties broken by `updated_at`.

### 5.3 Up Next (compact list, 2-3 rows)

Thin row, priority dot using `context.color_hex` (per §6.4), no extra chrome.

### 5.4 Today's schedule

Same as today but wired to the calendar endpoint (§8). Keep it to 3 visible, "see all" → Calendar tab.

### 5.5 Stale nudge

**Only appears if stale count > 0.** Tight single row: "2 items have gone quiet" → taps through to Tasks tab scrolled to stale section. No colored background.

### 5.6 Home header

```
[ Greeting, FirstName ] [ ] [ ]
Wed · Apr 23 7
```

Gear → Settings stack (new, §10). Bell → Notifications screen (new, §11.3). Streak pill next to date.

The name comes from `await storage.getFirstName()`, hydrated at login. No hardcoded "Jordan."

### 5.7 FAB actions (locked)

```
Add task ← first (primary)
Add expense
```

Removed: `Capture note`, `Add event`, and `Start focus` (Focus is killed entirely per §0.3).

### 5.8 Pending-captures row

Per §0.1 (Inbox killed). Pending AI captures from `/api/tasks/capture/process/` that have not yet been confirmed/discarded appear as a single thin row on Home above Up Next: `"3 captures to review →"`. Tap → a vertically-stacked confirm/discard sheet that reuses the decision logic from `ui/src/components/tasks/CapturePreview.tsx` (JSX rewritten in RN). If there are no pending captures, the row is hidden.

---

## 6. Tasks tab

### 6.1 Structure (top to bottom)

1. **Stale items** - at the top to nudge, as you asked. Small table, amber meta text per design language. Each row has an inline "Snooze 1 day" affordance so stale at the top does not become anxiety wallpaper.
2. **Boss card (if any)** - `BossAlertCard` equivalent when a priority-1/2 task is open and not yet started.
3. **Today** - compact rows.
4. **Upcoming** - as a **table** (tight cell heights), mirroring `ui/src/components/tasks/TaskTable.tsx` row-density rules.
5. **Completed today** - strike-through, collapsed by default, shows only today's. Not historical - that avoids the "fake progress scroll" anti-pattern.

Removed: the "Enter Focus Mode" button (per prompt). No Focus entry anywhere - killed per §0.3.

### 6.2 Row-tint rules (copy from design language, RN translation)

```
Overdue → bg tint #FEF2F2 (red-50/70), meta #DC2626
Today → bg tint #FFF7ED (orange-50/80), meta #EA580C
Tomorrow → bg tint #F0F9FF (sky-50), meta #0284C7
Normal → bg tint #FAFAF9 (stone-50/70), meta #6B6860
```

Row padding scales with `estimatedMinutes`: ≤29 min → 8px V, ≤60 min → 14px V, >60 min → 20px V.

Title text is always `#1A1916`. You have a memory rule against tinted card backgrounds - **the task table is an explicit exception per the design language** (see `design-language.md` §Task Table). The exception is only the row background on a table row, not a standalone card. I want to flag this because your feedback memory will probably flag me otherwise; you ratified the exception upstream.

### 6.3 Completion animation (per §1.5)

```ts
// NATIVE/src/components/tasks/TaskRow.tsx (pseudocode)
function TaskRow({ task, onComplete }) {
 const strikeWidth = useSharedValue(0); // 0..1
 const checkOpacity = useSharedValue(0);
 const containerScale = useSharedValue(1);

 async function handleComplete() {
 await Haptics.notificationAsync(Success);
 strikeWidth.value = withTiming(1, { duration: 220 });
 checkOpacity.value = withDelay(120, withTiming(1, { duration: 160 }));
 containerScale.value = withSequence(
 withTiming(0.98, { duration: 120 }),
 withTiming(1, { duration: 160 }),
 );
 if (task.villainLevel === 'boss') {
 await new Promise(r => setTimeout(r, 120));
 await Haptics.impactAsync(Heavy);
 showBossDefeatedToast(); // 2s bottom toast, "Boss defeated."
 }
 setTimeout(() => onComplete(task.id), 520); // fire API after animation
 }
 // Render: Animated.View with scale, Animated.View with width for the strike line,
 // Animated.View for the check. Title stays in place; it gets a strike, not replaced.
}
```

Server call is `patch /api/tasks/:id/ { status: 'completed' }` (per `tasks.api.ts`).

### 6.4 Priority dot color = job-context color

You asked for this. `Task.context.color_hex` is already in the API payload (`tasks.api.ts:18`). Use it instead of the `priority`-based color for the **left dot**. Keep priority as a separate, smaller indicator on the right (or a thin strip on the far right, 2px wide × full row height - per design language "thin progress-style accents are fine").

### 6.5 Add Task form

Full RN rewrite of `NewTaskPanel.tsx`. Same fields, same validation, same payload:
- Title (autofocus, "Start with a verb" placeholder - matches your CLAUDE.md rule)
- Context (required; segmented control across the three contexts from `/api/accounts/contexts/`)
- Project (optional; dependent on context; typeahead → bottom-sheet picker)
- Priority (1-5 pills, color from `PRIORITY_META`)
- Deadline date + time (RN `DateTimePicker`)
- Estimated time (hours 0-2, minutes 0-59; enforce ≤120 min)
- Collaborators (optional; filtered to active context)

Submit → `createTask` from `tasks.api.ts`. Haptic on save.

UI shell: `BottomSheet` (you already have a component) expanded to ~85% screen height. Not a full modal - easier to dismiss.

### 6.6 Stale at top - counter-argument

You want stale at the top. I agree, but add a one-swipe "Not now, remind me tomorrow" action on each stale row. Without it, stale items at the top become anxiety wallpaper. Put the nudge button inline so you have an out.

---

## 7. Home FAB and sheets

Already covered in §5.7. One extra thing: make the FAB long-press trigger **Emergency mode** (per `mobile.md`), which is a calm-off-white full-screen with "What's the one thing?" + a 60-second breathing ring. You did not ask for this, but it's in the design spec and it's one of the best ADHD features of the platform - worth v1.

---

## 8. Calendar tab

### 8.1 Onboarding / first-run picker

If `storage.get('calendarPicked') !== 'yes'` on Calendar tab mount (or app mount - better), show a full-bleed "Pick a calendar" screen.

```ts
// pseudocode
import * as Calendar from 'expo-calendar';

async function initCalendarFlow() {
 const { status } = await Calendar.requestCalendarPermissionsAsync();
 if (status !== 'granted') return showDeniedScreen();
 const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
 // show list, user picks one (or many); we store their ids + chosen default job-context
 await storage.set('calendarPicked', 'yes');
 await storage.set('calendarIds', JSON.stringify(picked.ids));
 await storage.set('calendarDefaultContext', picked.contextSlug);
}
```

Remove the current "Connect calendars" card buried under the Day tab. Kill the Week tab entirely (per prompt).

### 8.2 Sync pipeline

On Calendar tab focus (and on app foreground), pull events from the selected native calendars for **today + next 14 days** and POST to Django as a delta.

```ts
// pseudocode
async function syncEvents() {
 const ids = JSON.parse(await storage.get('calendarIds') ?? '[]');
 const start = startOfDay(new Date());
 const end = addDays(start, 14);
 const nativeEvents = await Calendar.getEventsAsync(ids, start, end);
 const payload = nativeEvents.map(e => ({
 external_id: e.id,
 title: e.title,
 starts_at: e.startDate,
 ends_at: e.endDate,
 location: e.location ?? '',
 is_all_day: e.allDay,
 attendee_count: e.attendees?.length ?? 0,
 // context is left null; server resolves from user's default + heuristics
 }));
 await api.post('/api/calendar/native-sync/', { events: payload, since: start, until: end });
}
```

**New Django endpoint needed** - `/api/calendar/native-sync/` - receives the list, upserts `CalendarEvent` by `(user, external_id)`, soft-marks anything in the `[since, until]` window that is missing from the payload as `is_cancelled=True` (the "deconflict when meeting changes" you asked for).

### 8.3 Agenda view

Make the whole tab a single `ScrollView` so tapping a calendar date scrolls the event list in view, *not* behind the calendar (you explicitly flagged this). Practical implementation: calendar grid at top, event list below, date-tap scrolls calendar → active date highlight, and passes `selectedDate` to event list which filters by day.

Remove the FAB on this tab.

### 8.4 Meeting notes

You asked: "I don't know if I can access the meeting notes documents, so let me know."

Honest answer:
- **iOS native Calendar (EventKit)** exposes `notes` on an event. `expo-calendar` does expose it via `Event.notes`. So yes, attach `notes` to the sync payload.
- **Google Calendar via iOS** mirrors `description` → `notes` field, so same answer for most people.
- Attached Google Docs: NO. Native calendar APIs do not expose linked-doc URLs. If you need them, you'd have to OAuth into Google Calendar directly (separate integration).

Recommendation for v1: ship with `notes` synced. Google Docs linking is a v2 via Google OAuth.

### 8.5 Calendar → LLM daily-brief context (locked)

Per your note: feed the day's calendar into the Pulse / daily-brief LLM call so it can reason about free time.

Working hours are hardcoded for v1: **10:00 - 19:00 local**. Put the constant in `intelligence/constants.py`:

```python
WORKING_HOURS_START = 10 # 10:00 local
WORKING_HOURS_END = 19 # 19:00 local
```

Expose them via an endpoint (`GET /api/accounts/working-hours/`) so mobile can render "Day" tab boundaries without guessing. Settings screen in v2 can edit these.

When `compute_pulse` runs, it pulls today's `CalendarEvent`s (non-cancelled, starts_at within today), subtracts them from the working-hours window, and passes a compact structure into the prompt:

```python
# pseudocode in intelligence/tasks.py
def _build_day_context(user):
 events = CalendarEvent.objects.filter(
 user=user,
 starts_at__date=today_local(user),
 is_cancelled=False,
 ).order_by('starts_at')
 busy_slots = [{'start': e.starts_at, 'end': e.ends_at, 'title': e.title} for e in events]
 free_slots = compute_free_slots(busy_slots, WORKING_HOURS_START, WORKING_HOURS_END)
 return {
 'working_window': f'{WORKING_HOURS_START:02d}:00-{WORKING_HOURS_END:02d}:00',
 'events_today': busy_slots,
 'free_slots_today': free_slots, # e.g. [{'start':'10:00','end':'11:30','minutes':90}]
 'total_free_minutes': sum(s['minutes'] for s in free_slots),
 }
```

The prompt then reads `free_slots_today` and phrases the Pulse body using it - e.g. "You have 90 min before your 11:30 call, and another 120 min after 14:00. The KCAA memo fits the morning block."

### 8.6 Attended-meeting → daily log (v2, deferred)

Per your note, log attended meetings to the daily log later. This is a post-v1 feature. For v1, `CalendarEvent` rows are the record; nothing writes into `media/notes/.../daily/`. We will revisit once the daily-log ingestion path is stable.

---

## 9. Finance tab

### 9.1 Wire to API

All data from `/api/finance/*` via copied `finance.api.ts`. Current dummy data → gone.

### 9.2 Settings gear in header

Top-right gear icon → pushes `/finance/settings` stack. Five tabs as sections (Income Sources, Commitments, Envelopes, Social Contexts, General), matching `ui/src/pages/Finance/settings/*`. On mobile, present as a vertical list of sections rather than tabs (cleaner on a phone).

### 9.3 Under Pressure card (the "super generic" one)

The current card is a flat list with warning icons. You want "gamify and a theme that makes sense."

Design proposal that stays inside the design language:
- Retitle: **"Envelopes leaning in"** (coach voice, not boss voice).
- Each pressure item gets a thin **tension bar** - not a standard progress bar, a hand-drawn SVG line that *stretches* the closer it gets to empty, with 3 tension states:
 - `early` - gentle curve, gray.
 - `tight` - straighter, slightly amber.
 - `snap` - straight and red (over-budget).
- The visual metaphor is a string about to snap. No tinted backgrounds.
- Sort by `days_until_depletion` ascending.
- Tap a row → `EnvelopeWatchlist`-style detail sheet (reference `ui/src/pages/Finance/EnvelopeWatchlist.tsx`).

Pseudo-code for the tension bar:

```ts
// curvature = f(spent/budgeted): 1.0 spent → 0 curvature, 0 spent → 1.0 curvature
function TensionBar({ pct, state }: { pct: number; state: 'early'|'tight'|'snap' }) {
 const curvature = Math.max(0, 1 - pct); // 0..1
 const midY = 20 - curvature * 10; // more curve when emptier
 const path = `M 0 20 Q 50 ${midY} 100 20`;
 const color = state === 'snap' ? '#DC2626' : state === 'tight' ? '#D97706' : '#9CA3AF';
 return (
 <Svg width="100%" height={24} viewBox="0 0 100 24">
 <Path d={path} stroke={color} strokeWidth={1.5} strokeLinecap="round" fill="none" />
 </Svg>
 );
}
```

### 9.4 Budgets card → 2-column

```
┌───────────────────────────────────┐
│ BUDGETS │
│ ┌─────────────┐ ┌──────────────┐ │
│ │ Rent │ │ Groceries │ │
│ │ 30,000 / 30,000│ │ 14,200 / 18,000│ │
│ │ │ │ │ │
│ └─────────────┘ └──────────────┘ │
│ ┌─────────────┐ ┌──────────────┐ │
│ │ Transport │ │ Utilities │ │
│ ... │
└───────────────────────────────────┘
```

Two-column `FlatList` with `numColumns={2}` and a thin progress bar per cell. Title/caps for the envelope name, tabular numerics for the amounts.

### 9.5 Add Transaction form

RN rewrite of `NewTransactionPanel.tsx`. Same fields. Hitting the Home FAB's "Add expense" and the Finance FAB both open the same sheet.

### 9.6 PIN / biometric gate

See §0.7 - pending your yes/no.

---

## 10. Settings

### 10.1 Entry point

Gear icon in the Home header (per prompt). Opens `app/settings/index.tsx` as a stack screen (not a modal - you want to drill down into sub-screens).

### 10.2 Sections

Adapted from `ui/src/pages/Settings/*` + Finance settings:

1. **Profile** - change first name, email (read-only for now), logout.
2. **Job contexts** - list, add, edit, set default. Pulls from `/api/accounts/contexts/` (copy `contexts.api.ts`).
3. **Notifications** - toggle per notification type, quiet hours.
4. **Appearance** - Inter ↔ Comic Neue toggle, haptic intensity (off / essential / full).
5. **Finance** - opens Finance-settings sub-stack (§9.2).
6. **Integrations** - GitHub OAuth state (read-only from `integrations.api.ts`).
7. **About** - version, licenses.

Every section is its own screen. No settings in a list on the first page beyond titles.

---

## 11. Notifications + Briefings

### 11.1 Local + remote

- **Remote push** (via Expo push service): briefings, meeting reminders, follow-up nudges. Sent by Django's existing `send_notification` Celery task.
- **Local** (`expo-notifications.scheduleNotificationAsync`): meeting "in 15 min" reminders precomputed after calendar sync. Survives offline and reduces Django load.

Register the Expo push token on login (§3.1).

### 11.2 Celery schedule

Locked at two briefings per §0.2:

```python
# adam/celery.py beat_schedule
'generate_pulse_morning': {'task': 'intelligence.tasks.compute_pulse', 'schedule': crontab(hour=7, minute=0), 'args': ('morning',)},
'generate_pulse_evening': {'task': 'intelligence.tasks.compute_pulse', 'schedule': crontab(hour=20, minute=0), 'args': ('evening',)},
```

Both send a push notification. Both write a `PulseSnapshot` row. On Home mount, the app pulls the latest snapshot; if its `generated_at` is newer than the last value stored in AsyncStorage, fire the haptic per §1.1.

Both calls include today's calendar (per §8.5) in the LLM context so the briefing is anchored to your real day.

### 11.3 Notifications screen

Opened from the bell icon. Lists last 50 notifications from `/api/intelligence/notifications/` (you'll need to add this endpoint; the web app doesn't surface this today - currently only the bell with an unread dot).

Row: title, body, time, context dot, action buttons per notification type (from `notifications.md`). Tapping the row deep-links via `expo-router`.

---

## 12. ADHD-specific things to instrument (bonus, answer yes/no)

These are cheap, high-leverage, and you will thank future-you:

1. **Day-long step counter at the bottom of Home.** "3 villains defeated today." Invisible until count > 0. Disappears at midnight. A single sentence.
2. **Auto-snooze suggestion** on any task untouched >4h: a dismissable thin row "This has been waiting 4h - snooze until tomorrow?" - prevents a task from silently becoming stale.
3. **Capture cooldown indicator** (`ui/src/pages/Finance/CooldownSurface.tsx` already exists for finance). Ship equivalent on task capture: after 3 captures in 5 minutes, next capture button turns into "Take a breath - or process those 3 first?" because rapid captures usually = dumping.
4. **Single-number "balance" chip** in Home header: `Job A 70 · Job B 20 · Personal 10` as a tiny horizontal stacked bar. Shows dual-job balance at-a-glance per the non-negotiable taxonomy.
5. **Context switch ping at 4pm** if you have been in one context all day. Coach tone: "Worth a 10-minute check on the other context?"

---

## 13. Django endpoints we need to add (summary)

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/accounts/login/` | POST | Email+password → token |
| `/api/accounts/logout/` | POST | Invalidate token |
| `/api/accounts/push-token/` | POST | Register Expo push token |
| `/api/intelligence/pulse/current/` | GET | Latest PulseSnapshot |
| `/api/calendar/native-sync/` | POST | Upsert events from `expo-calendar` |
| `/api/intelligence/notifications/` | GET | Last 50 notifications for Notifications screen |
| `/api/intelligence/notifications/:id/read/` | POST | Mark read |

New model: `PulseSnapshot(user, moment, title, body_md, emblem_state, stats_json, generated_at)`.

All existing endpoints already work under `TokenAuthentication` (global default) once the token is registered.

---

## 14. Risks & honest concerns

1. **Font loading on cold start.** Inter + Plus Jakarta + Comic Neue + Fraunces + Caveat is 5 families. RN font load blocks the splash. Use `expo-font`'s `useFonts` hook and only load Inter + Plus Jakarta at boot. Lazy-load Comic Neue when Dump mode toggles on; lazy-load Fraunces/Caveat when the Pulse card mounts.
2. **Reanimated 4 + Worklets 0.7 are newish** (your `package.json`). Expect paper-cuts on some animations. Fall back to `Animated` from React Native if a specific animation misbehaves.
3. **Native calendar permissions are sticky on iOS.** If the user denies once, re-prompting requires settings navigation. Build a "Permission blocked - open Settings" fallback screen.
4. **Token auth without refresh** = if the token is ever invalidated server-side, the user is logged out. For a single-user app that's fine; don't over-engineer refresh tokens.
5. **PulseSnapshot cache invalidation.** If you complete a boss task at 2pm and the next Pulse isn't until 6pm, the hero is stale. Add a cheap in-app override: `if last_completed_at > pulse.generated_at && delta > 60min → call compute_pulse inline`. Don't spam it - rate-limit to once per 15 minutes.
6. **The "Pulse" renaming.** I suggested "Pulse" for the 4x/day hero because "briefing" feels morning-only. If you hate it, something else, but give it a name that is not "hero." Naming matters for how you talk about the feature when debugging it.

---

## 15. Remaining open questions

All strategic decisions are locked at the top. These are the smaller ones I still want a yes/no on before implementation:

1. **Hero card name**: "Pulse" works for the 2x/day cadence but is only one of a few reasonable names. Alternatives: "Brief", "Signal", "Check-in". Your call.
2. **Emergency mode**: the "what is the one thing" + 60s breathing ring from `mobile.md`. Ship behind FAB long-press, or skip for v1? (It is cheap but it is also the kind of feature that gets discovered by accident.)
3. **Dump mode toggle (Comic Neue)**: ship in v1 Settings, or v2? It is trivial to wire but adds a font-load cost.
4. **Completed-today section on Tasks**: collapsed-by-default (my rec) or expanded? Collapsed keeps the tab visually quiet; expanded gives a visible "I did things" receipt.
5. **Balance chip on Home header** (Job A / Job B / Personal stacked bar, from §12): ship v1 or v2?
