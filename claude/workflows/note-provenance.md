# Note Provenance Workflow

Use stable filenames and explicit content markers.

## File Naming

- Daily logs stay `YYYY-MM-DD.md`
- Do not prepend emojis or source labels to filenames
- Agents should treat the path as canonical and stable

## Frontmatter

Every note should carry a computed provenance field:

```md
---
title: Daily Log
context: personal
type: daily_log
source_mix: mixed
---
```

Allowed values:

- `human_only`
- `ai_only`
- `mixed`
- `reviewed`

## Body Markers

Use explicit source markers in the body so a daily scanner can classify the file:

```md
## Raw input
[source::human]

I want reminders before tasks go stale.

## AI draft
[source::ai]

The app should support stale-task reminders and push notifications.

## Reviewed output
[source::reviewed]

This section was edited and accepted by me.
```

Rules:

- Put one marker directly under the section heading
- Keep markers literal and machine-readable
- Do not use emoji prefixes in the body
- Do not rely on color or HTML blocks for provenance

## Classification Rules

The daily provenance scanner classifies notes like this:

- `reviewed` if `[source::reviewed]` exists anywhere in the body
- `mixed` if both `[source::human]` and `[source::ai]` exist
- `ai_only` if only `[source::ai]` exists
- `human_only` if only `[source::human]` exists

If a note has no markers, the scanner leaves `source_mix` unchanged unless run with an explicit fallback.

## Writing Agent Rule

When an agent creates or rewrites notes:

1. Keep the canonical path unchanged.
2. Add explicit `[source::...]` markers to authored sections.
3. Preserve user-written sections unless asked to rewrite them.
4. If the agent refines prior AI text that the user has accepted and edited, mark that section `[source::reviewed]`.

## Automatic Daily Logs

The scheduled `generate_daily_logs` task writes daily logs as:

- filename: `YYYY-MM-DD.md`
- frontmatter: `source_mix: ai_only`
- section markers: `[source::ai]` under generated sections

If a human later edits those files and adds human-authored sections, the
provenance scanner can reclassify them as `mixed` or `reviewed`.
