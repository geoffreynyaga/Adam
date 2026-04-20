# Finance Feature

## Mental model

Runway is the primary number. Balance is secondary. Every UI decision follows from this: if a component competes with runway for attention, it is wrong.

## Envelope pressure — what belongs in the rail watchlist

The right-rail `EnvelopeWatchlist` shows envelopes that are under active pressure. The criteria is deliberately narrow.

### Only `telescoping_notice` envelopes appear

`telescoping_notice` is a backend-computed signal. It means: at your current burn rate for this envelope, you will overshoot the allocation before the cycle ends.

This is the only signal we trust for the pressure rail because:

- It is time-aware. Half-paid rent with 25 days left is not pressure. The same half-paid rent with 2 days left is. A frontend percentage threshold cannot know the difference.
- It is computed against actual transaction history, not a static allocation fraction.

### What is explicitly excluded

**Overspent envelopes** (`remaining_kes < 0`) do not appear in the pressure rail.

Reasoning: the money is already spent. There is no pending decision. Surfacing it as "pressure" implies there is something you can do about it, which is false. Overspent envelopes are visible in the full envelope grid below the center lane, with red treatment, which is the right place for accountability information.

**Frontend threshold math** (`remaining < 20% of allocation`, etc.) is excluded because it is time-blind. Any threshold we invent will produce false positives on early-cycle envelopes and miss late-cycle risk on envelopes that look fine at 50% remaining but have only 2 days left.

### If telescoping is not flagging something you expect

That is a backend problem, not a frontend problem. The fix is in the `telescoping_notice` computation in the `finance` Django app, not in adding more frontend criteria to the watchlist. Adding client-side fallback criteria would create two inconsistent sources of truth.

## Sober review (CooldownSurface)

Pre-spent items are promises you made that are entering their 7-day review window. The three actions are:

- **Honour** — convert the promise to an actual transaction
- **Draft** — cancel the promise and generate a message draft you can copy and send to the person
- **Silent** — cancel the promise without generating a message

The rail card uses `justify-between` to keep `[Honour]` on the left and `Draft · Silent` grouped on the right. This avoids text wrapping in the 280px rail. Do not restore full-width stacked buttons — they are too heavy for this surface.

## Two-column layout

Desktop layout: `grid-cols-[1fr_280px]` with `items-start` and `lg:sticky lg:top-0` on the right rail.

Center lane (input and interpretation, in order):
1. `TransactionQuickAdd`
2. `AnalysisAccordion`
3. `RecentTransactions` (5 rows default, expandable to 20)
4. `EnvelopeGrid` (full grid, progress bars matter for obligation tracking)

Right rail (obligations and pressure points):
1. `CooldownSurface` — shown only when pre-spent items exist
2. `InterContextTransferList` — shown only when open loans exist
3. `EnvelopeWatchlist` — shown only when telescoping envelopes exist

All three rail components return `null` when empty. The rail has no chrome of its own.

Mobile: single column, stacking order matches the center lane order, with rail components inserted after quick capture.
