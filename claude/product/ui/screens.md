# Screens

All screen specs using the minimal design language. See `product/ui/design-language.md` for colors, typography, and layout rules.

---

## 1. War Room (Home) — `/`

The morning command center.

**Layout (top to bottom):**
- **Header bar:** "Good morning, Geoff" + current date. Current level badge. Mood remains on the home surface instead of becoming another destination.
- **The Now Card:** Large white card with 4px left border in job color. Task title (large, `#111827`, semibold), job-context label (small, gray), thin progress bar, "Attack this villain" / "Start Focus" button (full-width, dark background). If it's The Boss: bold text + small red dot.
- **Top 3 Priorities:** Three smaller cards. Each: 4px left job border, title, thin progress bar, deadline ("2 days left" in amber if near, "Overdue" in red if past).
- **Stale Items:** Collapsible section. Header in amber: "3 items need attention." Each row: item title, days since last touch, "Reschedule" / "Archive" tappable actions.
- **People to Ping:** Horizontal scrollable row of initials avatars. Small amber dot on anyone with an overdue follow-up.
- **Calendar Preview:** Compact horizontal timeline bar. Events as labeled blocks, color-bordered by job context.
- **Mood check-in:** Calm right-rail card near the top. Score 0-5, optional comment, and either a time-of-day label or a start/end window. It should feel reflective, not clinical.
- **AI Suggestion:** Subtle card at bottom. Indigo left border (`#4F46E5`), coach-tone text. Max 2 sentences.

**FAB:** Chat bubble, bottom-right, always visible.

---

## 2. Tasks — `/tasks`

**Filter bar:** Three toggle pills (Canonical / Drones / Personal in muted job colors), status filters (active / completed / stale), sort (priority / deadline / newest).

**Task list:** Vertical cards. Each card:
- 4px left job-context border
- Task title (large, `#111827`)
- Thin progress bar (2px, gray → job color)
- Priority indicator: priority 5 = small red dot, priority 4 = amber dot, 1-3 = none
- Tags as small rounded pills (`#F3F4F6` background, `#374151` text)
- Deadline with countdown — amber if < 3 days, red if overdue
- Boss task: title in bold + small red dot

**Completed tasks:** Green checkmark + strikethrough title + reduced opacity.

**Empty state:** "No villains today. Capture something?" with a plus button.

**FAB:** Chat, bottom-right.

---

## 3. Focus Timer — `/focus`

**Villain Selection (initial):**
"What villain are we defeating?" — top 3 priority tasks shown as selectable cards with thin progress bars. Or type/search for a different task.

**Timer Active:**
- Task title at top (with 4px job border)
- Thin progress bar below title
- Large circular timer. Thick arc depletes as time counts. Numbers in bold Inter.
- Preset buttons: "25 min" / "45 min" / "Custom" (small, below timer)
- Small "Log Distraction" button — opens quick picker without stopping timer
- "I need a break" link — pauses timer, starts 5-min break countdown

**Session Complete:**
- "Villain Defeated!" (green checkmark, brief scale animation) or "Session ended. You showed up." (neutral)
- Session report card: planned vs actual, distractions (icons + counts), damage dealt (%)
- "Start another?" button

---

## 4. People — `/people`

**Mind Map View (default):**
Network/node graph. Center = you. Nodes = contacts. Proximity = recency. Size = frequency. Color = relationship strength (green/amber/red). Tapping a node opens detail panel.

**List View (toggle):**
Vertical list. Each row: name, org, last contact date, relationship strength bar (thin, 0-100), follow-up indicator.

**Person Detail (slide-in panel):**
- Name, org, job-context tag
- Relationship strength score (large number, circular progress indicator)
- "Last contact: 5 days ago" with color indicator
- Interaction timeline (calls, emails, meetings with dates + notes)
- Effort logged entries (amber indicator for no-response attempts)
- Quick actions: "Call" / "Draft message" / "Set follow-up"

---

## 5. AI Chat — `/chat` (and bottom-sheet from FAB)

**Full-screen:**
- Chat bubbles. User messages right-aligned, `#F3F4F6` background. AI messages left-aligned, small indigo left border (`#4F46E5`). AI avatar = small Nyaga logo.
- AI **action cards** inline: "Created a task for you" with embedded task card (title + progress bar + "Edit" button). Or draft message in blockquote with "Review & Send" / "Edit" / "Discard".
- Typing indicator: three pulsing dots.
- Input bar: large text field, mic button, send button.
- AI responses < 200 words. Always ends with ONE next action.

**Bottom-sheet (from FAB):**
Same interface, 70% screen height, draggable to full-screen. Shows last 5 messages.

---

## 6. Notes — `/notes`

**Two panels (web):**

Left panel (1/3):
- Search bar (semantic)
- Tabs: All / Canonical / Drones / Personal / People / Learning
- Note list: title (bold), first-line preview (gray), date, tags as tiny colored pills
- "New Note" button

Right panel (2/3) — The Editor:
- Toolbar: Bold, Italic, H1/H2/H3, Bullet, Numbered, Checkbox, Code, Link, Image | Font toggle: "Focus" (Inter) / "Dump" (Comic Neue) | Tags (editable pills) | Auto-save indicator
- Editor: rich markdown, 1.7 line height, 680px max width, clean and distraction-free
- Right sidebar (collapsible): Related Notes (3-5 by semantic similarity), AI Tags (suggested, tap to accept), metadata (created, modified, word count, linked tasks)

**Empty state:** "Start writing. Dump mode is on — spelling doesn't matter." (Comic Neue font)

---

## 7. Metrics / Dashboard — `/metrics`

**Top row:** Three big number cards:
- "Tasks Defeated" (this week, green accent)
- "Focus Hours" (this week)
- "EF Debt Score" (lower is better, color-coded)

**Gamification row:** Level badge + XP progress bar + current streak + longest streak.

**Dual-Job Balance Table:** See `product/features/metrics-gamification.md`.

**Charts:** Completion trend, mood/energy pattern, response time trend.

**Mood placement:** Mood does not get its own left-sidebar entry by default. Capture belongs in War Room because it is part of the regulation ritual. Review belongs in Metrics because that is where patterns and correlations become useful.

**Achievements grid:** Earned = full color; unearned = dim outline with "?".

---

## 8. Settings — `/settings`

Clean, form-based. Sections:
- Profile: name, avatar, timezone
- Job contexts: manage the three (color, label)
- Notification preferences: quiet hours, per-category toggles
- Home/Work locations: coordinates for location auto-tagging
- Integrations: GitHub, JIRA, Calendar (connected/disconnected + sync button)
- Appearance: font mode default (Focus / Dump)
- Data: export all data, delete account

No dark mode toggle — the app is always light (minimal design).

---

## 9. Emergency Mode (Overlay)

Activated by "I'm overwhelmed" button (War Room or FAB long-press).

- Screen fades to calm off-white (`#F8F9FA`)
- All cards, charts, and distractions disappear
- Center: "What's the ONE thing we can do right now?" — large, calm text
- 1-3 cards maximum, plain text only (no progress bars, no badges, no numbers)
- Each card: one button — "Do this" or "Skip"
- Bottom: "Take a breath. You're doing fine." — small, gentle
- Exit: "I'm ready to come back"

---

## Mobile-Specific Notes (Expo)

- Bottom tab navigation: Home / Tasks / Focus / People / Metrics
- FAB on every tab above the tab bar
- Now Card takes most of the Home screen — swipe up for the rest
- Voice mic prominent on chat bottom sheet
- Cards full-width, no side-by-side
- Note editor: single-panel, no sidebar (tags and related notes behind a menu)
- All same colors and typography adapted for thumb-reach and single-column layout
