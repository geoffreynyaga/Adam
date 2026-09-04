# ADAM Design System — Orizuru

Replaces the dawn / frosted-glass world. That world was generated from a
"meditation-app calm, welcoming, never high-contrast" brief and rendered as
warm sand, coral orange, a friendly serif and a handwriting face: the house
style of every AI product of the last two years, and at odds with a product
whose language is boss, villain and threat brief.

## Direction contract

**THESIS.** A day is one sheet folded a set number of times, in order, one
fold at a time. The surface refuses the dashboard: no grid of same-size cards,
no simultaneous regions competing for attention, no hero-metric tiles.

**OWN-WORLD.** Flat paper ground, sumi ink, one vermilion used as a solid
field roughly four times per screen and never as a glow. Hairline rules divide;
containers do not. A numbered margin column runs the left edge. Recognisable
with every word removed by the rule rhythm and the numeral column alone.

**STORY.** The user reads one number, one title, one action, and leaves. What
is not the next fold is deliberately quiet, present but unlit.

**FIRST VIEWPORT.** Date and name at top left, small. Beneath it, fold 01: the
task that matters, at display scale, with its deadline in tabular figures and a
single vermilion action. The remaining folds sit below as numbered rules, one
line each. Nothing else competes above the fold.

**FORM.** Orizuru crane fold sequence, candidate 3 of the grounded list, seed
key f44ec021, staged as a plain ordered sequence rather than a sweep or a
weighted drag.

## Color

```
--paper      #F4F4F1   page ground. flat. no gradient, no grain
--paper-2    #EDEDE9   recessed band, used sparingly
--sumi       #1A1A1A   primary text
--ink-fade   #6E6B66   secondary text
--ink-ghost  #A5A29B   tertiary, numerals at rest
--rule       #D9D8D3   hairline
--rule-2     #C4C2BC   hairline, emphasised
--vermilion  #D83A2E   THE accent
--gold       #B08A2E   the active-step mark, one per screen
```

Vermilion appears roughly four times per screen: the active fold's numeral, the
primary action, an overdue marker, and nothing else. It is always a solid field
or solid text, never a gradient, never a glow, never a tint behind content.

**Job contexts do not get colors.** Orange previously meant both "accent" and
"canonical", so the accent could never be read as "this is the action". Context
is now a text label plus a rule weight:

```
canonical         1px solid rule
precision_drones  1px rule, 3px dash
personal          1px rule, 1px dot
```

## Type

Two families. No display serif, no handwriting face.

| Role | Family | Notes |
|---|---|---|
| Everything | Zen Kaku Gothic New | 400 / 500 / 700. Quiet humanist gothic, readable at task-title size |
| Measurement only | Zen Kaku Gothic New tabular, falling back to ui-monospace | Deadlines, counts, times, running totals |

Monospace is for measurement, never for atmosphere. There are no tracked
uppercase eyebrows. Section labels are small, sentence case, `--ink-fade`.

Scale: 11 / 13 / 15 / 20 / 32 / 44. Display capped at 44px. Tracking floor
-0.02em, applied only above 32px.

## Surface

- **No cards.** Content sits directly on paper, separated by hairline rules and
  space. Nested containers are forbidden.
- Radius 0 on rules and bands; 2px on interactive controls only.
- No `backdrop-filter`, no translucency, no gradient, no grain, no orbs.
- Shadows only on genuinely floating layers (panels, popovers), with a real
  offset and soft blur. Never a zero-offset halo.

## Space

One rhythm: 4 / 8 / 12 / 20 / 32 / 48 / 80. More space above a heading than
below it, but the page is a working surface, not a gallery: rows are 12px, a
section heading clears 12px below and the block above it clears 48px. The
margin column is a fixed 56px gutter above 768px and collapses to 36px below.

**Layout.** The sheet is 1280px at most. Above 1024px it is two columns,
`1.55fr / 1fr`, divided by a vertical hairline.

The left column is the sequence: fold 01, then the numbered folds, then the
week's shape and what has been set aside. The right column is context the user
reads but does not act on from here: the brief, meetings, people, meeting items,
the check-in. Context sits beside the sequence, never below it, so the sheet
does not run on vertically. Below 1024px the right column stacks under the left
in the same order.

## Motion

- One authored moment: the active fold settles on load, 240ms, exponential
  ease-out, from an already-visible default.
- No ambient loops. No breathing, pulsing, blinking, floating or shimmering.
- Hover and state transitions 120ms.
- `prefers-reduced-motion: reduce` removes the settle.

## Voice

- No shame language. Never name what the user dropped.
- The task is the adversary, never the person.
- No emojis, no em-dashes, no decorative glyph icons in content rows.
- Labels name their action. Numbers state their unit.
- The italic-orange tail word and the tilted handwriting voice are gone and are
  not to be reintroduced.

## What is gone, do not add back

Warm sand or cream grounds. Coral orange. Fraunces, Caveat, Geist, Inter,
Instrument Sans, IBM Plex Mono. Frosted glass and `backdrop-filter`. Floating
gradient orbs and the paper-grain overlay. Random card tilt and the
scattered-notes style. Tracked uppercase mono eyebrows. Colored top or left
accent lines on cards. Gradient-tinted rail cards. The hero-metric tile row.
Decorative glyph icons inside task rows.
