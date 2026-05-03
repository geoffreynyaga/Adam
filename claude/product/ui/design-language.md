# Design Language — Dawn / Frosted Glass

**Philosophy.** Calm, character-driven, meditation-app calm wrapped around a playful-and-honest voice. The "War Room" is the canonical screen: a soft dawn-sky background, breathing motion, generous space, frosted glass cards that sample the colour behind them. Brand voice is the orange italic last word.

The villain framing stays in language. The visual treatment is dawn light over paper.

This file is the source of truth. When in doubt, look here before adding new chrome to a screen.

---

## 1. The shifting dawn background

Every screen sits on the same fixed-attachment dawn gradient. Only content scrolls; the gradient never moves. Cards sample the colour behind them, so the same card looks slightly different in different parts of the page — alive, not pasted on.

Implemented in `ui/src/input.css`:
- Three radial regions over a vertical linear base: lilac top-left, peach top-right, sage bottom-right.
- Soft SVG noise on top via `body::before` with `mix-blend-mode: soft-light; opacity: .5` so the gradient reads as paper, not as a digital fill.
- Three blurred orbs in `<Orbs />` (`ui/src/components/layout/Orbs.tsx`) drift on a 22s cycle, out of phase, behind the content.

Do NOT add `bg-white`, `bg-stone-50`, or any opaque app-shell background. They block the dawn.

---

## 2. Color tokens

All defined in `ui/tailwind.config.js` and mirrored as CSS vars in `:root` for raw CSS use.

```
cream  #F7F1E8   paper base
mist   #EFE6F0   lilac wash
peach  #FBE4D2   warmth
sage   #E5EDDF   calm
sky    #E4ECF3   cool

ink    #2A2440   deep aubergine, NOT black
ink-2  #3D3656
mute   #8A8499

orange / primary  #E8540D   THE accent. one accent.
evening           #1F1D38   boss card. calm midnight.

ctx-green   #5A8A6E   personal context
ctx-indigo  #6E66C9   precision_drones context
```

**Single-accent discipline.** Orange `#E8540D` is the only loud colour. Job contexts (`canonical`, `precision_drones`, `personal`) appear as a 2px **top** accent line on cards, never a left border, never a tinted card background in the main column.

Allowed context colours by use:
- `canonical` → orange (top line on villain cards, ctx text label)
- `precision_drones` → indigo (top line, ctx text label)
- `personal` → green (top line, ctx text label)

**Never** use orange as: card background, card border, full section background, filled status indicator.

`stone.*` tokens still exist in Tailwind config for transitional code. New code should not reference them — use `ink`, `ink-2`, `mute`, `cream` instead.

---

## 3. Typography

| Role | Family | Used for |
|------|--------|----------|
| UI / body | **Geist** | Default sans on every label, button, body line, sidebar item. The `font-sans` Tailwind class resolves to Geist. |
| Display | **Fraunces** | "Display moments" only: morning greeting, big section titles ("Up _next_."), boss villain name, large numerals, page titles in `PageWrapper`, headline of any tinted right-rail card. Enable `opsz` 144 + `SOFT` 80 for soft-feeling display. |
| Hand | **Caveat** | The orange voice. Tilted -1° to -2°. Used sparingly: morning sub line, briefing status label, "they want a verdict" tag, balance tilt headline. |
| Mono | **JetBrains Mono** | Eyebrow labels (`.eyebrow` utility), timer digits, deltas, deadline pills, mono meta lines, source-icon eyebrow rows on cards. |

**Italic + orange = emphasis on the last word.** "Good morning, _Geoffrey_." "Up _next_." "Going _stale_." This is the brand. Apply on the last word of every display title, with the SVG squiggle underline reserved for the morning greet.

Loaded via Google Fonts CDN in `ui/templates/ui/index.html`. No `@fontsource` deps.

---

## 4. Cards & surfaces

The primitive is `.card-frost` (defined in `ui/src/input.css`):

```css
background: rgba(255,255,255,.62);
backdrop-filter: blur(14px);
border: 1px solid rgba(42,36,64,.10);
border-radius: 18px;
```

Use it for any data card in the main column. There's also `.card-frost-strong` (`.78` opacity, `blur(18)`) when more contrast is needed.

**Right-rail accent cards** may carry a tinted gradient overlay. Currently used:
- **Mood** — peach gradient + soft orange glow shadow `0 16px 40px -24px rgba(232,84,13,.35)` (most prominent).
- **Today (Calendar)** — sky gradient.
- **This week (stats)** — mist gradient.
- **AI coach** — lilac→white gradient with indigo accent type. Currently hidden (defer until coach endpoint exists).

These tints stay on the right rail. Main-column data cards stay neutral frosted.

**No left borders, anywhere.** Job context shows as a 2px top accent line on villain cards and a colored swatch in the dual-job balance bars. Never a left border, never a filled card background.

Eyebrow utility `.eyebrow` (mono, 11px, uppercase, `letter-spacing: .14em`, `text-mute`) is the standard label above sections, cards, and stat values.

---

## 5. The Boss card

The one place we go dark — calm midnight indigo `#1F1D38` (NOT black), with two soft radial overlays that pulse on an 8s `boss-breath` cycle. The orange pulse dot, blinking timer separators, and shimmer sweep on the "Attack this villain" CTA are the only "alarm" affordances on the entire page.

Boss has its own typographic scale:
- Boss name: Fraunces clamp 28-44px, italic-orange tail word.
- Timer: JetBrains Mono clamp 26-40px, blinking orange colons.
- Eyebrow: mono 11px, salmon `#FFB494`.
- Caveat scribble appears only when the deadline is exceeded.

Component lives at `ui/src/components/tasks/BossAlertCard.tsx`. Reused on the WarRoom and the `/ui/focus/` featured villain slot. Keyframes in `ui/src/input.css` (`boss-breath`, `boss-pulse`, `timer-blink`).

---

## 6. Motion language

- **Slow.** Default ease curve `cubic-bezier(.2, .8, .2, 1)` (CSS var `--ease-calm`); durations 700–1300ms (not 200ms).
- **Breathing, not flashing.** The brand pulse, boss glow, and orbs all run on 4–8s cycles.
- **Reveal on scroll.** Use `framer-motion` for the staggered reveal on the Up Next grid (~70ms stagger).
- **Underline draws on entry.** SVG `stroke-dashoffset` animation; only used once per page (the morning greet's italic-orange word).

---

## 7. Layout

```
┌─ sidebar (224px, frosted) ─┬─ canvas ─────────────────────────────────┐
│ brand (Fraunces "ADAM"     │ Morning header [greet | icon-btns]        │
│ + breathing dot)           │ ─────────────────────────────────────────  │
│ nav                        │ Threat brief (full width left col)         │
│                            │ Boss villain card                          │
│ user (gradient avatar)     │ Up next (3-col masonry)     │ Mood card    │
│                            │ Dual-job balance            │ Today        │
│                            │ Going stale (sage band)     │ This week    │
│                            │ ───── end of brief ─────                   │
└────────────────────────────┴────────────────────────────────────────────┘
```

Sidebar uses a frosted gradient panel (`rgba(255,255,255,.45 → .20)` + `backdrop-blur-md`). Active nav item: `bg-white/78` + 3px orange left bar via `::before`. Inactive: `text-ink-2/80` with `hover:bg-white/55`.

Right rail collapses below 1280px (TODO: not yet wired in step 11; will be enforced in step 13 cleanup).

---

## 8. Component inventory

Living inventory — update when components land.

- `Sidebar` (`components/layout/Sidebar.tsx`) — frosted nav, breathing brand dot, gradient avatar with first initial.
- `Orbs` (`components/layout/Orbs.tsx`) — three blurred discs; mounted once in `AppLayout`.
- `PageWrapper` (`components/layout/PageWrapper.tsx`) — transparent header; Fraunces title (clamp 22-28), `.eyebrow` subtitle.
- `MorningHeader` (inline in `pages/WarRoom/index.tsx`) — date eyebrow, Fraunces greet with italic-orange first name + SVG squiggle, Caveat sub line.
- `BriefingCard` (inline in `pages/WarRoom/index.tsx`) — frosted card, mono eyebrow on left, Caveat tilted status label on right, mono expand/collapse.
- `BossAlertCard` — see section 5.
- `UrgentTaskCard` (`components/tasks/UrgentTaskCard.tsx`) — frosted villain card with 2px top ctx accent, mono eyebrow row, Geist title, mono estimate + deadline pills.
- `BalanceSection` (`pages/WarRoom/BalanceSection.tsx`) — dual-job bars from `weeklyStats.context_breakdown`.
- `StaleItemsSection` (`pages/WarRoom/StaleItemsSection.tsx`) — sage band with Caveat "they want a verdict" tagline, mono N ITEMS count.
- `StaleItemRow` (`components/tasks/StaleItemRow.tsx`) — dust glyph + title + mono `untouched · Nd`.
- `PeopleToPing` (`pages/WarRoom/PeopleToPing.tsx`) — frosted card, horizontal avatar row (4-tone gradient avatars).
- `MoodCheckInCard` (`components/mood/MoodCheckInCard.tsx`) — peach gradient + orange glow card.
- `CalendarPreview` (`pages/WarRoom/CalendarPreview.tsx`) — sky gradient frosted card with mono meeting times.
- `StatCard` (`components/ui/StatCard.tsx`) — frosted nested card with Fraunces 30 value + mono eyebrow.
- `IconBtn` (inline in MorningHeader) — 38px frosted circular button.

---

## 9. Voice & copy

- **Italic-orange last word.** Every display title uses it. "Good morning, _Geoffrey_." "Going _stale_." "Up _next_."
- **Caveat sparingly.** Always tilted -1° to -2°. Used on: morning sub line, briefing status, stale tagline, balance tilt headline.
- **Lowercase Caveat.** When inside Caveat, prefer lowercase ("read me first", "they want a verdict", "the deck is stacked. let's clear it.") — it reads as handwritten.
- **No shame.** Never "you missed", "you failed", "you forgot". The card stays calm even when you didn't.
- **Mono for measurements.** Times, days, percentages, counts, deadlines, deltas. JetBrains Mono.
- **No emojis.** Anywhere. Not in copy, not in code, not in commit messages.
- **No em-dashes or en-dashes.** Use a period or a ":" or a sentence break.
- **Task titles start with a verb.** "Submit findings on issue 265", not "Issue 265 submission".
- **The boss CTA is always "Attack this villain".** Don't soften it.

---

## 10. What's deferred

These are explicitly **not** implemented yet — don't replicate them from the old doc:

- Quick-capture overlay (⌘K / Space) — biggest ADHD usability win, separate feature work.
- Emergency mode ("What's the ONE thing?") — sidebar persistent button.
- Time-of-day gradient shift — one CSS var swap on a 6h cron.
- Drag-to-reorder Up next.
- Streak ring (replaces the dropped XP/level pill once streak metric ships).
- AI coach right-rail card — wait for the coach endpoint.
- Tweaks panel (accent / density / right-rail / coach / hand-voice toggles) — out of scope until the rest stabilises.
- Calendar-style time blocks above Today.
- Sound chimes for focus start/end.

---

## 11. What's gone (do not add back)

The old "Minimal Notion-like" system is replaced. Specifically gone:

- White app-shell background. The dawn gradient is the background.
- `bg-stone-{50,100,200}` on cards. Use `card-frost`.
- Colored left borders for job context. Use 2px **top** accent.
- Tinted card backgrounds for status (overdue red, today orange). Status lives in the eyebrow, the deadline pill, and the timer.
- The "scattered notes" landing-page card style. (That spec lives in the old marketing doc; the app itself is the dawn system.)
- XP / level pill in the sidebar.
- Pulsing-heart icon in the mood idle state.
- `Syne` and `Plus Jakarta Sans` font defaults (still loaded in `index.html`; will be removed in cleanup once no usages remain).
