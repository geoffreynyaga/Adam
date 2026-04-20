# Finance Redesign Plan

This plan is based on the current Finance implementation and the project UI guidance in:

- `claude/product/ui/design-language.md`
- `claude/product/ui/screens.md`
- `claude/reference/design-decisions.md`

The goal is to improve information hierarchy without drifting away from the repo's core design language: light theme, restrained orange accent, Inter-led readability, generous spacing, and calm surfaces.

## 1. Keep runway as the page anchor

1. `RunwayHero` should remain the primary visual object at the top of the page.
2. On desktop, it should stay full-width above any multi-column layout.
3. Reason:
   - the finance plan says runway is the main number, not balance
   - if it is reduced into a narrow center column, the core finance mental model is visually weakened
4. Improve the hero itself by:
   - keeping the large runway number
   - tightening the secondary lines
   - making risk text clearer but still calm
5. Avoid:
   - colored card backgrounds
   - large red fills
   - over-styled "danger" states

## 2. Split the page into a decision lane and a watchlist rail

1. After the runway hero, move to a two-column desktop layout.
2. The center column becomes the decision lane:
   - `TransactionQuickAdd`
   - `AnalysisAccordion`
   - `RecentTransactions`
3. The right column becomes the watchlist rail:
   - `CooldownSurface`
   - `InterContextTransferList` when present
   - envelope pressure / envelope risk cards
4. This matches actual usage better:
   - center = input and interpretation
   - right = obligations and pressure points
5. On mobile, collapse back to one column with order:
   - runway
   - quick capture
   - sober review
   - inter-context transfers
   - analysis
   - envelopes
   - recent activity

## 3. Move Quick Capture above Analysis

1. `TransactionQuickAdd` should come immediately below `RunwayHero`.
2. Reason:
   - capture is the primary action on this page
   - analysis is secondary and reflective
3. Recommended order in the center lane:
   - runway
   - quick capture
   - analysis log
   - recent transactions
4. Keep the capture surface visually simple and fast:
   - one main input
   - minimal framing
   - helper examples de-emphasized

## 4. Make the right rail sticky on desktop

1. The right rail should use sticky positioning under the page header.
2. This is especially useful for:
   - sober review items
   - outstanding inter-context transfers
   - compact envelope pressure items
3. Reason:
   - these are not feed items
   - they are pending obligations that should remain visible while scrolling transactions or reading analyses
4. Keep the rail visually quiet:
   - white / near-white cards
   - standard gray border
   - no stacked colored chrome

## 5. Redesign Envelopes for the right rail instead of moving the current grid as-is

1. Do not move the current full `EnvelopeGrid` into the sidebar unchanged.
2. The current grid is too broad and too repetitive for a rail.
3. Replace it with a compact `EnvelopeRiskList` or `EnvelopeWatchlist`.
4. Suggested content for each item:
   - envelope name
   - remaining KES
   - one calm pace line if telescoping
   - optional tiny allocation/spent meta
5. Prioritisation should be:
   - overspent envelopes first
   - telescoping envelopes second
   - low remaining fixed envelopes third
6. Keep the full envelope grid available lower on the page or behind expansion if needed.

## 6. Strengthen Sober Review visually without breaking the calm design language

1. `CooldownSurface` should become the most visually important card in the right rail when items exist.
2. It should not use loud warning styling.
3. Instead, improve emphasis through:
   - stronger heading hierarchy
   - tighter card spacing
   - clearer action grouping
   - more visible due-state copy
4. Use the project rules:
   - no orange card backgrounds
   - no filled red danger panels
   - standard light card surface with subtle border
5. If one item is due now, it should feel intentionally prominent, not accidentally buried.

## 7. Keep Inter-context Transfers in the right rail, but only when relevant

1. The current conditional rendering is directionally correct.
2. The entire section should stay hidden when there are no open transfers.
3. When shown, the section should focus on unresolved balances only.
4. Recommended fields per transfer card:
   - from context -> to context
   - outstanding amount
   - original amount
   - sent date
   - expected return date if present
5. Avoid showing settled history here.
6. Settled history, if needed later, belongs in a drawer or secondary detail surface.

## 8. Make Recent Transactions feel like a primary surface, not a footer

1. `RecentTransactions` should become a major center-column block.
2. It currently does useful work, but visually reads too low-priority.
3. Improvements:
   - slightly stronger section framing
   - improved row spacing
   - better visual weight on amount and counterparty
   - preserve envelope and status metadata, but keep them quieter than amount
4. This block is where the user confirms "what actually happened", so it should not feel like a tail section.

## 9. Tighten Analysis Log presentation

1. `AnalysisAccordion` should remain in the center lane, above recent transactions.
2. But it should be visually compressed when empty or sparse.
3. Suggested adjustments:
   - smaller collapsed height
   - more explicit summary line
   - reduce dead horizontal space
4. It should feel like a useful briefing strip, not a large empty container.
5. Daily / weekly / monthly entries should remain readable, but the component should not dominate the page unless there is meaningful content.

## 10. Typography recommendations for Finance

1. Use `Inter` for body, tables, transaction rows, and all reading-heavy content.
2. Keep `Syne` for compact section labels and selected headers, as already used in the finance forms.
3. Do not introduce decorative or marketing fonts here.
4. Recommendations:
   - page title: standard current treatment
   - section headings: small, clear, slightly emphasized
   - runway number: large tabular numeric treatment
   - transaction amounts: semibold numeric emphasis
   - right-rail meta text: small `text-stone-500` or `text-stone-400`
5. Avoid:
   - too many font switches within one card
   - loud badge typography
   - colored heading text as a substitute for hierarchy

## 11. Color recommendations for Finance

1. Follow the design-language palette strictly:
   - white background
   - `#F9FAFB` / white card surfaces
   - `#E5E7EB` borders
   - `#111827` primary text
   - `#6B7280` secondary text
   - `#EA580C` as the single accent
2. Orange should be used for:
   - CTA buttons
   - focus rings
   - small section markers
   - selected highlights
3. Avoid:
   - orange card borders across whole sections
   - red-filled warning cards
   - job-context-colored chrome
4. Risk states should mainly be expressed through:
   - text
   - compact labels
   - selective red or amber text only where necessary

## 12. Card treatment recommendations for Finance

1. Finance should fully align with the shared card system:
   - near-white card background
   - subtle border
   - rounded corners
   - shadow only when necessary
2. Avoid mixing too many card densities on one page.
3. Suggested grouping:
   - hero card: runway only
   - action card: quick capture
   - data card: analysis log
   - feed card: recent transactions
   - rail cards: sober review, transfers, envelope pressure
4. Each card should have a clear role.
5. Remove any accidental repetition where multiple blocks use nearly identical headings and padding without distinct purpose.

## 13. Spacing and page density adjustments

1. The current Finance page is readable, but too vertically repetitive.
2. After the two-column split:
   - increase distinction between major blocks
   - reduce empty vertical padding inside low-information cards
   - keep generous padding only where it supports decision-making
3. Use more compact cards in the right rail than in the center lane.
4. Keep the center lane wider and calmer.

## 14. Proposed target desktop structure

1. Full-width top:
   - `RunwayHero`
2. Two-column body below:
   - center:
     1. `TransactionQuickAdd`
     2. `AnalysisAccordion`
     3. `RecentTransactions`
   - right rail:
     1. `CooldownSurface` if items exist
     2. `InterContextTransferList` if open loans exist
     3. compact envelope watchlist
3. Optional lower full-width section:
   - full `EnvelopeGrid`, only if still needed after a compact watchlist exists

## 15. What is currently missing from the redesign thinking

1. Empty-state strategy for each block after layout changes.
2. Mobile-first stacking order and collapse behavior.
3. Whether the full envelope grid should remain on the main Finance page at all.
4. Whether recent transactions should gain filtering controls on-page.
5. Whether analysis should show only the latest item by default, with older entries collapsed.

## 16. Recommended implementation order

1. Re-layout the page:
   - runway full-width
   - two-column body
2. Move:
   - quick capture to center top
   - sober review to right rail
   - inter-context transfers to right rail
3. Add a compact envelope watchlist for the right rail.
4. Re-style `RecentTransactions` for stronger center-lane presence.
5. Compress `AnalysisAccordion` empty and collapsed states.
6. Re-evaluate whether the full envelope grid still belongs on the main page.

