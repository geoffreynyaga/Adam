# Design Language — Minimal Notion-Like

**Philosophy:** Calm by default, rewarding on completion. Not gaming, not dark. More Notion/Linear than Fortnite. The ADHD accommodations are expressed through layout, copy, and interaction design — not neon colors.

The villain framing stays in language and copy. The visual treatment is clean and professional.

---

## Color Palette

| Role | Color | Hex | Notes |
|------|-------|-----|-------|
| Background | White | `#FFFFFF` | Always. Every screen. |
| Surface / Cards | Near-white | `#F9FAFB` | Card backgrounds, panels |
| Border / Divider | Light gray | `#E5E7EB` | Subtle separation between elements |
| Primary text | Near-black | `#111827` | All body text |
| Secondary text | Gray | `#6B7280` | Metadata, timestamps, labels |
| Canonical accent | Muted orange | `#C2440F` | Left border on Canonical cards |
| Precision Drones accent | Muted blue | `#0369A1` | Left border on Drones cards |
| Personal accent | Muted lavender | `#6D5FA6` | Left border on Personal cards |
| Success / Completion | Green | `#16A34A` | Checkmark, completion state |
| Stale / Overdue | Amber | `#D97706` | Overdue indicator |
| Boss task / High danger | Red | `#DC2626` | Priority 5 indicator, boss task |
| AI companion | Indigo | `#4F46E5` | Chat bubbles, AI messages |

Job-context colors appear **as left card borders only** — not as full card backgrounds, not as full-screen accents.

---

## Typography

Same two-font strategy. Same rationale. No changes.

| Mode | Font | Why |
|------|------|-----|
| Focus / Read mode | Inter | High readability, low visual fatigue |
| Dump / Draft mode | Comic Neue | Reduces perfectionism barrier |
| Code / Data | JetBrains Mono | Monospace for technical content |
| Numbers / Metrics | Inter Tight or Tabular | 700 bold for large stat numbers |

User can toggle between Focus mode (Inter) and Dump mode (Comic Neue) app-wide.

---

## Layout Principles

These are non-negotiable ADHD accommodations — not aesthetic choices:

- **Max content width: 720px**, centered. Reduces eye-tracking fatigue.
- **Extreme padding.** Cards have 24-32px internal padding, 16-20px gaps between.
- **One thing at a time.** The Now Card on home shows ONE task. Everything else hides behind tabs.
- **Large tap targets.** Buttons minimum 48px height, primary actions 56px+.
- **Progress tracking visible** — thin progress bars (2-3px height) on tasks, gray → muted job color as work advances.
- **Streak counters** always visible on the home screen.
- **Mood check-in** accessible from home without navigation.
- **Emergency mode** — accessible from the War Room and FAB long-press. Even calmer with the minimal design.

---

## Cards

Cards are the primary UI element. Each card:

- **Background:** `#F9FAFB`
- **Border:** 1px `#E5E7EB`, 12px radius
- **Left accent border:** 4px wide, job-context color (muted orange / blue / lavender)
- **Internal padding:** 16-24px
- **Shadow:** subtle, `box-shadow: 0 1px 3px rgba(0,0,0,0.06)`

The left accent border is the **only** place job-context colors appear prominently.

---

## What Changes vs Dopamine-Dark

| Element | Dopamine-Dark (old) | Minimal (new) |
|---------|---------------------|---------------|
| Background | `#0A0E14` (off-black) | `#FFFFFF` (white) |
| Card backgrounds | `#141820` | `#F9FAFB` |
| Job-context color usage | Full card background tints | 4px left border only |
| Success celebration | Cyber lime flash + confetti | Green checkmark + brief scale animation |
| Boss task indicator | Crimson border glow + 👹 | Bold text + red dot indicator |
| Progress / health bars | Tall health bars with gradient | 2-3px thin progress bars |
| Stale item indicator | Orange pulse glow | Amber text color + small icon |
| Emergency mode background | `#060A10` (deeper dark) | `#F8F9FA` (calm off-white) |
| The Now Card | Dark with glowing accent | Large white card, clean, prominent |

---

## What Stays Unchanged (Non-Negotiable Accommodations)

- Max content width 720px
- Extreme padding (24-32px internal card padding)
- One thing at a time (Now Card on home)
- Large tap targets (48px+ buttons)
- Progress tracking visible on tasks
- Streak counters
- Mood check-in
- Emergency mode (calmer with minimal design)
- **Villain framing in copy/language** — tasks are still "villains," the boss is still "The Boss," completion is still "Villain Defeated" in the text. Only the visuals are calm.
- The Comic Neue / Inter toggle
- Job-context color coding (via 4px left border)
- FAB for chat on every screen

---

## Animations & Feedback

Less dramatic than dopamine-dark. Still satisfying:

- **Task completion:** Green checkmark with a brief scale animation (1.0 → 1.2 → 1.0). No full-screen confetti.
- **Boss task completion:** Slightly larger checkmark animation + a one-line "Boss defeated." text moment. Not a full-screen event.
- **Progress bar:** Smooth fill as work accumulates. Gray → muted job color.
- **Stale items:** Amber color only. No pulsing.
- **Chat messages:** Slide in from bottom, same as before.
- **Page transitions:** Smooth horizontal slide.

---

## Iconography

Simple, geometric, monoline icons. Phosphor Icons or Lucide style. Same as before — these work on white backgrounds too.

---

## The Now Card (Minimal Version)

Large and prominent. Clean white background with a 4px left accent border in the current task's job-context color. Contains:

- Task title (large, `#111827`, `font-weight: 600`)
- Job-context label (small, muted, `#6B7280`)
- Thin progress bar (2px, gray → job color)
- Estimated time remaining
- Large "Start Focus" button (full-width, `#111827` background, white text)

No glows. No health bars. The "villain" framing is in the copy, not the visuals: the Start button can say "Attack this villain" instead of "Start Focus."
