# ADAM Design Pivot — Dawn / Frosted Glass

Pivot from "Minimal Notion-like white" to a calm, character-driven dawn dashboard. Source: `ui/tmp/` (Claude design exploration). Screenshots in `ui/tmp/Screenshot 2026-05-02*.png` are inspirations, not literal layouts.

This file is the working plan. Each commit ticks one checkbox and updates "Notes" under that step. Final step rewrites `claude/product/ui/design-language.md` so future LLM agents inherit the new system.

---

## Principles (canon, do not drift)

1. One accent: orange `#E8540D`. No second loud color. Job contexts are typographic + a 2px **top** accent line, never left borders, never tinted card fills in the main column.
2. Frosted glass cards over a fixed dawn gradient. Cards `rgba(255,255,255,.62)` + `backdrop-filter: blur(14px)` + 1px ink border at 10% alpha.
3. Right-rail accent cards may use peach / sky / mist / sage gradient tints. Main-column data cards stay neutral frosted.
4. Calm motion: 700–1300ms, `cubic-bezier(.2,.8,.2,1)`. Breathing on 4–8s cycles. No 200ms snap, no flashing.
5. Typography: Geist for UI/body, Fraunces for display moments only (greeting, big section titles, boss name, large numerals), Caveat for the orange voice (sparingly, always tilted), JetBrains Mono for timer / eyebrow / deltas. Italic-orange-last-word is the brand.
6. No emojis. No em-dashes. No shame copy.
7. Skip features that have no backing data. Derive when possible. Never invent fake metrics.

---

## Data reality (what we keep, drop, derive)

| Tmp design element | Decision | Source |
|---|---|---|
| Greeting + date | Keep | `getMe`, local date |
| Weather strip | Drop | no data |
| Level/XP pill | Drop | no XP system. Replace with streak ring later if streak metric ships |
| Notification + quick-capture icon buttons | Keep | existing nav |
| Threat brief | Merge into existing `BriefingCard` (restyle voice + eyebrow) | `getTodayBriefing` |
| Boss villain card | Keep | derived from `bossAlertTask` (already computed) |
| Boss HP % | Derive: `min(elapsed_since_created / (deadline - created), 1)` for overdue, else `clamp(elapsed / total, 0, .95)`. If no deadline, hide bar. | task fields |
| Boss "time exceeded" timer | Show only when `deadline < now`. Otherwise show "time remaining". | deadline |
| Up next grid | Keep, restyle `UrgentTaskCard` to villain card | tasks |
| Going stale section | Keep, sage band | existing `StaleItemsSection` |
| Dual-job balance | Keep, map from `weeklyStats.context_breakdown` | API |
| People to ping | Keep, restyle to avatar row | existing `PeopleToPing` |
| Mood card | Keep, restyle | existing `MoodCheckInCard` |
| Today event list | Map to existing `CalendarPreview` | calendar API |
| This week stats | Keep | `weeklyStats` |
| AI coach card | Defer until coach endpoint exists. Hide for now. | none |
| Tweaks panel | Defer. Out of scope for pivot. | n/a |
| Quick-capture ⌘K, Emergency mode, time-of-day shift, drag-reorder, sound | Defer. Separate feature work after pivot lands. | n/a |

---

## Token plan

`tailwind.config.js` extend.colors:

```
cream #F7F1E8   mist #EFE6F0   peach #FBE4D2   sage #E5EDDF   sky #E4ECF3
ink #2A2440     ink-2 #3D3656  mute #8A8499
orange #E8540D  evening #1F1D38
green #5A8A6E   indigo #6E66C9
```

Replace existing `primary.DEFAULT #EA580C` with `#E8540D`. Keep `stone.*` for now (used widely); deprecate gradually.

Fonts: add Geist (sans body), keep Fraunces (display), keep Caveat (hand), add JetBrains Mono (mono). Drop Syne / Plus Jakarta Sans from defaults; remove after step 8.

Global CSS in `input.css`: dawn radial-gradient body background (fixed-attachment), `.orbs` container with 3 blurred discs (lilac/peach/sage, 22s float keyframes, staggered delays), SVG noise overlay at `mix-blend-mode: soft-light; opacity: .5`.

CSS vars on `:root` mirror tokens so non-Tailwind raw CSS (orbs, gradients) reads same source.

Card primitive: new `.card-frost` utility class in `input.css` (or `@layer components`) so we can apply consistently without Tailwind arbitrary values everywhere.

---

## Step-by-step (commits)

Each step is one commit. Do not commit until user reviews.

- [x] **1. Tokens + global background + fonts.** Update `tailwind.config.js` (colors, fontFamily). Add Geist + JetBrains Mono via Google Fonts CDN (no `@fontsource` dep needed). Update `input.css` with `:root` vars, dawn gradient body, `.orbs`, noise SVG, `.card-frost` component class. No page-level changes yet. Verify visually: every existing page sits on dawn bg without breaking.
  - Notes: Tokens added (`cream/mist/peach/sage/sky/ink/ink-2/mute/evening/ctx-{green,indigo}`), `primary #EA580C → #E8540D`, default `sans` now Geist-first, `mono` = JetBrains Mono. New `<Orbs />` component mounted in `AppLayout`. Dropped `bg-stone-50` from `AppLayout`, `bg-white border-r border-stone-200` from `Sidebar`, `bg-stone-50 border-b border-stone-100` from `PageWrapper` header, and the white line under ADAM logo. Loading-screen bg switched cream so transition lands on dawn.

- [x] **2. Sidebar.** Restyle `components/layout/Sidebar.tsx` to frosted panel, breathing brand dot (4s pulse), Geist labels, mono level/xp line removed (replace with name only). Keep existing nav items + routes.
  - Notes: Frosted gradient panel (`rgba(255,255,255,.45→.20)` + `backdrop-blur-md`). Tried `adam_logo.png` brand image; reverted to Fraunces "ADAM" wordmark (logo too small at sidebar scale). Brand-breathe keyframe added in `input.css`. Active nav = `bg-white/78` + 3px orange left bar via `::before`. Footer: gradient lilac→peach avatar with first initial in Fraunces, name only, no XP/level. Dashed top border on footer. Geist on all labels.

- [x] **3. PageWrapper + WarRoom morning header.** Move title out of `PageWrapper` border-stroked header into a transparent header. `WarRoom` gets a `Morning` block: Fraunces greeting with italic orange last word, mono date eyebrow, Caveat sub ("the deck is stacked. let's clear it."), notification + quick-capture icon buttons. No weather, no XP pill.
  - Notes: WarRoom drops `PageWrapper` and builds its own shell. New `MorningHeader` + `IconBtn` components inline. Squiggle underline on the italic-orange first name via inline SVG bg. Notification button → `/ui/suggestions/`, plus → `/ui/tasks/` (real wiring later). `Up next` and `This week` labels migrated to `.eyebrow` utility class. Other pages still use `PageWrapper` until step 11; will revisit then.

- [x] **4. BriefingCard restyled as Threat brief.** Frosted card, mono eyebrow with breathing dot, Fraunces title with italic orange tail, Caveat foot line. Keep expand/collapse + status logic. Drop dot-color triplet; status shows in eyebrow text only.
  - Notes: Eyebrow `Threat brief · HH:MM · <status>` with subtle pip + Caveat "read me first" tilt. Body unchanged (BriefingContent). Mono expand/collapse. `briefingDotColor` map dropped. Briefing has no separate title field so no Fraunces display title was needed; the briefing text body itself is the content.

- [x] **5. BossAlertCard.** Calm midnight `#1F1D38` bg, two soft radial overlays on 8s `bossBreath` cycle. Fraunces 50px boss name, italic orange villain word. Derived HP bar (rule above; hide if no deadline). Time-exceeded vs time-remaining mono digits with blinking colons. Orange "Attack this villain" CTA with shimmer sweep.
  - Notes: Full rewrite. Two-column body on md+ (title left, timer right). HP bar dropped (no progress data planned). Tag = `BOSS TASK · CONTEXT` only (overdue redundancy with timer killed). Fraunces clamp 28-44px. Timer mono clamp 26-40px with blinking orange colons. Caveat scribble only when overdue. Boss-breath / boss-pulse / timer-blink keyframes added in input.css. Same component now also rendered as the featured villain on `/ui/focus/` (replaced the old `VillainCard featured` slot).

- [x] **6. UrgentTaskCard → VillainCard.** Frosted card, 2px **top** accent line per `data-ctx`. Geist title (sans, not Fraunces). Mono eyebrow row: priority dot + overdue tag + context label. Thin progress bar derived from elapsed/deadline. Mono deadline pill. Remove all colored left borders + tinted backgrounds from existing implementation.
  - Notes: Rewrote `UrgentTaskCard.tsx` (still that filename — `VillainCard.tsx` is a separate Focus list card and gets its own pass). 2px top accent line via absolute span (canonical=#E8540D, precision_drones=#6E66C9, personal=#5A8A6E, opacity .6). Priority dot top-right (red ≥5, amber 4). Mono eyebrow with source icon + `overdue · Nd` (red) + ctx label tinted in accent. Geist title 15.5/18 px. Mono estimate pill + mono deadline pill (red overdue / orange normal). Progress bar dropped (no progress data). Project + active subtask kept as low-key sub-lines.

- [x] **7. Right rail cards.** `MoodCheckInCard` → peach gradient + soft orange glow shadow. `CalendarPreview` ("Today") → sky gradient. `This week` stats → mist gradient. AI coach card stays hidden (defer). Right rail sticky on >=1280px viewport.
  - Notes: Mood: peach gradient + `0 16px 40px -24px rgba(232,84,13,.35)` glow + 18r. Faint stone-* labels bumped to `text-ink-2` font-semibold (eyebrows) and chip pills moved to `border-ink/15 text-ink-2` for contrast. Calendar: sky gradient frosted card; meeting buttons `bg-white/55 → bg-white` with mono time and Fraunces italic empty state; `SectionHeader` import dropped. This-week: mist gradient frosted wrapper, `StatCard` rebuilt as frosted Fraunces 30px value + mono eyebrow + mono sub, 3-col grid. Sticky-on-1280px not done — defer to Step 11 layout pass. AI coach hidden as planned.

- [x] **8. StaleItemsSection.** Sage band background, Caveat tagline ("they want a verdict"), mono item count. Existing reschedule/archive actions kept.
  - Notes: Sage gradient band wrapper (rgba 229,237,223 .65→.85, sage border, 20r, blur 10). Fraunces 24 light "Going _stale_." with italic-sage tail + Caveat tilted "they want a verdict". Mono `N ITEMS` count on right. `StaleItemRow` stripped of white card chrome — dust glyph + title + mono `untouched · Nd` + sage-bordered Reactivate / muted Dismiss. Big day-counter "scream" replaced with calmer mono meta (amber tint at 7+ days).

- [x] **9. PeopleToPing avatar row.** Horizontal scroll row of circular initials, overdue dot indicator, Geist names + mono "last contact" meta. Derive overdue from existing relationship data.
  - Notes: Frosted card wrapper, eyebrow + mono `N overdue` count. 108px wide person buttons in horizontal scroll. 48px Fraunces-initial avatar with 4-tone gradient picked by jobContext (personal→green, precision_drones→cool, canonical→warm) with name-hash fallback. Amber/red overdue dot top-right (amber ≤2d late or due-today, red 3d+). Mono meta: `2d late` / `today` / `tomorrow` / `in Nd` / `no date`. Dropped PingCard / DueDisplay / CountdownTimer / SectionHeader / org-row / interaction-type pill / summary.

- [x] **10. Dual-job balance.** New section above stale (or below up-next) reading from `weeklyStats.context_breakdown`. Three bars, swatch + mono percent. Caveat tilt headline ("tilt: 64% canonical, 18% personal") computed live.
  - Notes: New `BalanceSection.tsx` reads `weeklyStats.context_breakdown`. Frosted card 20r, eyebrow + Fraunces 22 sub headline. Three bars in a 3-col md grid: mono ctx label with swatch + Fraunces 24 `done / total` + mono `% defeated` + thin progress track in ctx color (canonical=#E8540D, drones=#6E66C9, personal=#5A8A6E). Caveat tilt line computed from highest vs lowest pct. Inserted in WarRoom main column between Up next and Stale. Right-rail `ContextBreakdown` left untouched for now (small inline summary). Side change: `BriefingCard` eyebrow simplified to `Threat brief · HH:MM` on left, status label moved right rendered Caveat tilted (replaces "read me first" line).

- [x] **11. Apply tokens + frosted cards to other pages.** One commit per page: Tasks, Calendar, People, Focus, Notes, Metrics, Reports, Suggestions, Settings, Singularity, Chat, Finance, GitHub. Replace `bg-white border border-stone-200` with `card-frost`. Drop colored left borders. Keep page-specific logic untouched.
  - Notes: Tasks, Calendar, People committed individually (b223e16, 2a78fbc, 91c8d85). Remaining 10 pages bulk-passed via a mechanical sed swap across `src/pages/{Focus,Notes,Metrics,Reports,Suggestions,Settings,Finance,GitHub}` + `src/components/people/NewPersonPanel`. Mappings: `border-stone-{100,200,300}` → `border-ink/{10,15,20}`, `bg-stone-{50,100,200}` → `bg-white/40`, `bg-ink/5`, `bg-ink/10`, `text-stone-{900..300}` → ink/ink-2/mute, dark `bg-stone-900` → `bg-ink`, dark hovers → `hover:bg-ink-2`. `'Syne'` font references swapped to JetBrains Mono. PendingSuggestionsCard in WarRoom and the deeper EditPanel form fields in People left as later cleanup. Singularity / Chat had no stone refs to swap. Mood pulse heart removal also folded in.

- [x] **12. Rewrite `claude/product/ui/design-language.md`.** Replace minimal-Notion canon with the dawn/frosted system. Update `claude/product/ui/screens.md` deltas. Add a "Voice & copy" section (italic-orange tail, Caveat sparingly, no shame, no emojis/em-dashes).
  - Notes: Full rewrite of `claude/product/ui/design-language.md` covering background, color tokens, typography, cards & surfaces, boss card, motion, layout, component inventory, voice & copy, deferred work, and "what's gone (do not add back)". `screens.md` not yet updated — flag if it diverges in practice. Future LLM agents now have a single canonical reference.

- [x] **13. Cleanup.** Remove unused tokens (Syne, Plus Jakarta Sans, old halo/flame keyframes if obsolete). Delete `ui/tmp/`. Run `npx fallow`. Verify no lint/type regressions.
  - Notes: Bulk sed pass swapped `'Syne'` and `'Plus Jakarta Sans'` font references to Geist; `'Inter Tight'` references → JetBrains Mono. Tailwind `display` family rebound to Fraunces; `jakarta` family removed. Google Fonts CDN link in `templates/ui/index.html` dropped Syne + Plus Jakarta Sans. Loading-screen wordmark switched from Syne to Fraunces (with `opsz`/`SOFT` axes). `font-display` Tailwind class swept to `font-serif`; `font-jakarta` swept to `font-sans`. `mood-pulse-core` / `mood-pulse-ring` keyframes removed from `input.css`. `ui/tmp/` deleted. `npx fallow` 166 health threshold issues — pre-existing baseline, maintainability 90.7. tsc clean. halo/flame keyframes in tailwind.config kept (still used by task-table tinting; revisit if dropped later).

---

## Deferred (post-pivot follow-ups, separate plan)

- Quick-capture overlay (⌘K / Space) — biggest ADHD win.
- Emergency mode ("What's the ONE thing?") sidebar persistent button.
- Time-of-day gradient shift (one CSS var swap, 6h cron).
- Drag-to-reorder Up next.
- Streak ring (replaces level/xp once streak metric ships).
- Optional sound chimes for focus start/end.
- Calendar-style time blocks above Today.
- AI coach card (after coach endpoint).

---

## Review protocol

1. I implement step N locally, no commit.
2. User runs UI, screenshots, accepts or rejects.
3. On accept: I commit + tick checkbox + add Notes line (what shipped, surprises).
4. On reject: I revise in place. Plan stays single source of truth.

Never commit without explicit accept.
