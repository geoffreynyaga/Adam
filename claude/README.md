# Claude Docs Map

This directory is organized by purpose first, not by topic.

## Folders

- `architecture/`: system design, app boundaries, stack, filesystem, project structure
- `product/`: product behavior, screen specs, UX rules, and feature definitions
- `agents/`: agent-facing guidance, tool call specs, and integration rules
- `workflows/`: repeatable operational flows like daily log analysis
- `operations/`: deployment, VPS sync, and environment-specific runbooks
- `integrations/`: external system integration specs
- `reference/`: formulas, design decisions, and stable lookup material

## Where To Look

- Need runtime agent guidance? Start in `agents/`
- Need screen or feature intent? Start in `product/`
- Need system boundaries or storage rules? Start in `architecture/`
- Need deployment or sync instructions? Start in `operations/`
- Need a repeatable process? Start in `workflows/`

## Canonical vs Runtime

- `claude/` holds git-tracked documentation and canonical agent guidance.
- `media/` holds runtime markdown state and optional overrides.

If a skill file exists in both places, treat `claude/` as the versioned source of truth unless the loader explicitly prefers a `media/` override.
