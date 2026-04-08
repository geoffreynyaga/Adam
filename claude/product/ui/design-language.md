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
| **Accent** | **Orange** | **`#EA580C`** | **CTAs, squiggly arrows, section markers, underlines, key highlights** |
| Accent hover | Dark orange | `#C2400A` | Hover state for orange buttons/elements |
| Success / Completion | Green | `#16A34A` | Checkmark, completion state |
| Stale / Overdue | Amber | `#D97706` | Overdue indicator *meta* text only — no colored backgrounds outside the task table |
| Boss task / High danger | Red | `#DC2626` | Bold text + small border badge only — no filled backgrounds |
| AI companion text | Gray | `#6B7280` | AI insight text — same as secondary text, no colored backgrounds |
| Progress bar fill | Gray | `#9CA3AF` | Thin progress bars — never job-context colors |

### Orange accent usage (`#EA580C`)

This is the single accent color across the entire product. Use it for:
- Primary CTA buttons and their text
- Hand-drawn squiggly arrows and annotation text
- Section label dashes/markers (`<span class="w-3 h-px bg-[#EA580C]">`)
- Decorative underlines on key headline words (SVG path, `stroke="#EA580C"`)
- Hand-drawn border badges (SVG path around text, not a filled pill)
- The "Outthink the Overwhelm" tagline when used as a standalone statement
- Input focus ring (`focus:border-[#EA580C]`)

**Never use orange as:** a card background, a card border, a full section background, or any filled status indicator.

### Badge style (not a generic pill)

Badges and labels use a hand-drawn SVG rectangle border, not a rounded pill with a tinted background. Example pattern:
```html
<div class="inline-block relative px-5 py-2.5">
  <svg class="absolute inset-0 w-full h-full overflow-visible" viewBox="0 0 220 38" preserveAspectRatio="none" fill="none">
    <path d="M4 4 C70 1, 150 3, 216 5 C218 14, 217 26, 216 34 C150 37, 70 35, 4 33 C2 24, 3 13, 4 4Z"
          stroke="#EA580C" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
  <span class="text-xs font-semibold text-[#EA580C] relative tracking-wide">Label text</span>
</div>
```

**Job-context colors are internal taxonomy only.** They appear as text labels — never as card borders, card backgrounds, or any colored UI chrome. Colored left borders and tinted backgrounds are a pattern to avoid — they read as boilerplate and distract from content.

---

## Typography

### App / Product UI

| Mode | Font | Why |
|------|------|-----|
| Focus / Read mode | Inter | High readability, low visual fatigue |
| Dump / Draft mode | Comic Neue | Reduces perfectionism barrier |
| Code / Data | JetBrains Mono | Monospace for technical content |
| Numbers / Metrics | Inter Tight or Tabular | 700 bold for large stat numbers |

User can toggle between Focus mode (Inter) and Dump mode (Comic Neue) app-wide.

### Task table titles

Task titles in the Mission Board table use **Plus Jakarta Sans** (`font-jakarta`, weight 600). It is geometric, rounded, and visually distinct from the Inter body copy used elsewhere in the table — creating a clear hierarchy between the title and all meta text (project name, badges, collaborators) without resorting to serif heaviness.

Tailwind utility: `font-jakarta font-semibold`

### Marketing / Landing Pages

Three-tier type system — do not use Inter for headlines on public-facing pages, it reads as generic:

| Role | Font | Weight | Why |
|------|------|--------|-----|
| Hero headline (h1) | Fraunces | 700 | Variable "wonky" serif — optically distinctive at large sizes, feels human not corporate. Enable `opsz` axis. |
| Section headings (h2), logo, taglines | Syne | 700–800 | Geometric, editorial, bold without being aggressive |
| Annotations, section labels, hand-drawn callouts | Caveat | 600–700 | Naturally hand-drawn feel — matches the squiggly arrow illustration motif |
| Body copy, UI copy, nav | Inter | 400–600 | Clean and readable, no fatigue |

**Google Fonts import (current, includes Plus Jakarta Sans):**
```
https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,700;1,9..144,400&family=Plus+Jakarta+Sans:wght@500;600;700&family=Syne:wght@700;800&family=Caveat:wght@600;700&family=Inter:wght@400;500;600&display=swap
```

---

## Layout Principles

These are non-negotiable ADHD accommodations — not aesthetic choices:

- **Max content width: 720px**, centered. Reduces eye-tracking fatigue.
- **Extreme padding.** Cards have 24-32px internal padding, 16-20px gaps between.
- **One thing at a time.** The Now Card on home shows ONE task. Everything else hides behind tabs.
- **Large tap targets.** Buttons minimum 48px height, primary actions 56px+.
- **Progress tracking visible** — thin progress bars (2-3px height) on tasks, gray fill only.
- **Streak counters** always visible on the home screen.
- **Mood check-in** accessible from home without navigation.
- **Emergency mode** — accessible from the War Room and FAB long-press.

---

## Cards

Cards are the primary UI element. Each card:

- **Background:** `#F9FAFB` (app) or `#FFFFFF` (landing page cards)
- **Border:** 1px `#E5E7EB`, 12px–16px radius (`rounded-xl` or `rounded-2xl`)
- **No left accent borders.** Job context is shown as a small text label, never as a colored border.
- **No colored backgrounds.** Even for AI messages or status indicators — use white/near-white only.
- **One exception:** A single dark card (`bg-[#111827]`) may be used in a group of cards to give visual weight to the most emotionally resonant item. White text, `#9CA3AF` for secondary text, `#EA580C` for the key phrase.
- **Internal padding:** 16-24px (app), 24-28px (landing)
- **Shadow:** subtle, `shadow-sm`. Upgrade to `shadow-md` on hover.

### Landing page "recognition" cards (scattered layout)

Cards in recognition/testimonial sections should feel like scattered notes — not a uniform grid. Patterns to use:

- **Tilt + hover snap:** each card gets a slight rotation (`-rotate-1`, `rotate-1`, `-rotate-2` etc.) with `hover:rotate-0 hover:-translate-y-1 transition-all duration-300`. The snap-to-straight on hover is intentional and satisfying.
- **Varied grid spans:** break out of uniform columns. Use a 6-col grid with cards spanning 2, 3, or full 6 cols across two rows, then a full-width anchor card.
- **Caveat voice labels:** each card opens with a small Caveat `text-[#9CA3AF]` label that gives it a voice — e.g. `"3:47 AM thought:"`, `"every. single. day."`, `"real story:"`, `"the worst part?"`.
- **Key phrase treatments (vary across cards, don't repeat the same style):**
  - `text-[#EA580C] font-bold` — raw orange emphasis
  - `underline underline-offset-2 decoration-[#EA580C] decoration-2` — orange solid underline
  - Wavy SVG underline (inline `<svg>` beneath a `<span class="relative inline-block">`)
  - `bg-[#FFF7ED] px-1 rounded` — warm highlight on a phrase (orange-tinted, not a card background)
  - Fraunces display treatment for the single most resonant phrase
- **Ghost watermark:** the full-width anchor card can have a large `text-[#F3F4F6]` Fraunces word in the background (`absolute`, `pointer-events-none`, `select-none`) — e.g. "overloaded".
- **Dark card:** the card with the highest emotional weight uses `bg-[#111827]` with a Fraunces quote at display size in `text-[#EA580C]`.

---

## Task Table (Mission Board)

The table is the primary task management surface. These rules override generic card/color rules where they conflict.

### Row deadline tones

Rows are tinted by deadline urgency. The tint communicates status at a glance; the title text is always dark for readability.

| Tone | Row background | Title text | Meta text (date/label) | Badge |
|------|---------------|------------|------------------------|-------|
| Overdue | `bg-red-50/70` | `text-stone-900` | `text-red-600` | red-100 fill, red-200 border |
| Today | `bg-orange-50/80` | `text-stone-900` | `text-orange-600` | orange-100 fill, orange-200 border |
| Tomorrow | `bg-sky-50` | `text-stone-900` | `text-sky-600` | sky-100 fill, sky-200 border |
| Normal | `bg-stone-50/70` | `text-stone-900` | `text-stone-500` | white fill, stone-200 border |

**Key rule:** task title text is always `text-stone-900` regardless of row tone. Urgency is expressed through background tint + meta/badge color only — never through colored title text. Colored title text on a colored background creates poor contrast and doubles up the signal unnecessarily.

### Row density

Row padding scales with `estimatedMinutes` to give heavier tasks more visual breathing room:
- ≤ 29 min → `py-2` (compact)
- ≤ 60 min → `py-3.5`
- > 60 min → `py-5`

---

## What Changes vs Dopamine-Dark

| Element | Dopamine-Dark (old) | Minimal (current) |
|---------|---------------------|-------------------|
| Background | `#0A0E14` (off-black) | `#FFFFFF` (white) |
| Card backgrounds | `#141820` | `#F9FAFB` |
| Job-context color usage | Full card background tints | Text label only |
| Success celebration | Cyber lime flash + confetti | Green checkmark + brief scale animation |
| Boss task indicator | Crimson border glow + 👹 | Bold text + small red-border badge |
| Progress / health bars | Tall health bars with gradient | 2-3px thin bars, gray fill |
| Stale item indicator | Orange pulse glow | Amber text color + small icon |
| Emergency mode background | `#060A10` (deeper dark) | `#F8F9FA` (calm off-white) |
| The Now Card | Dark with glowing accent | Large white card, clean, no border accents |
| AI note cards | Indigo tinted background | White card with gray border |

---

## What Stays Unchanged (Non-Negotiable Accommodations)

- Max content width 720px
- Extreme padding (24-32px internal card padding)
- One thing at a time (Now Card on home)
- Large tap targets (48px+ buttons)
- Progress tracking visible on tasks
- Streak counters
- Mood check-in
- Emergency mode
- **Villain framing in copy/language** — tasks are still "villains," the boss is still "The Boss," completion is still "Villain Defeated" in the text. Only the visuals are calm.
- The Comic Neue / Inter toggle
- FAB for chat on every screen

---

## Animations & Feedback

- **Task completion:** Green checkmark with a brief scale animation (1.0 → 1.2 → 1.0). No full-screen confetti.
- **Boss task completion:** Slightly larger checkmark animation + a one-line "Boss defeated." text moment.
- **Progress bar:** Smooth gray fill as work accumulates. No color changes.
- **Stale items:** Amber text color only. No pulsing, no colored backgrounds.
- **Chat messages:** Slide in from bottom.
- **Page transitions:** Smooth horizontal slide.

---

## Iconography

Simple, geometric, monoline icons. Phosphor Icons or Lucide style.

---

## The Now Card

Large and prominent. Clean white card with standard gray border. Contains:

- Task title (large, `#111827`, `font-weight: 600`)
- Job-context label (small text, `#6B7280`)
- Thin gray progress bar (2px)
- Estimated time remaining
- Large "Attack this villain" / "Start Focus" button (full-width, `#111827` background, white text)

No glows. No colored borders. No health bars.
