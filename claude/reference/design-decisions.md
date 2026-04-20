# Spec: Open Design Decisions and Opinions

Answers to your specific concerns, stated as decisions.

---

## LLM Output → Database: How It Works

"How do I save LLM output to the database if I can't be sure it's correct JSON?"

**You don't parse free-form text. You use tool_use.** Full details in `specs/agent-to-django.md`. The short version:

1. **Tool use (function calling)** — Claude/GPT APIs structurally guarantee valid JSON matching your schema. You define the schema, the API enforces it. No parsing, no regex, no hoping.
2. **DRF serialisers** — validate that the values are semantically correct (priority in range, dates valid, FKs exist).
3. **1-retry cap** — if validation fails, retry once with the error message. If it fails again, stop and flag for user review. No infinite loops — the cap is hardcoded.

This is ~50 lines of Python. No OpenClaw. No LangChain. No framework.

---

## Dark Theme vs Plain Black-and-White

**Use the dopamine-dark theme. Not plain black-and-white.**

The design inspiration images you saved show rich, dark themes with colour accents. This is correct for ADHD:

- Plain black-and-white provides zero visual reward feedback. Your ADHD brain gets no dopamine hit on task completion.
- The cyber lime (#CCFF00) success flash on task completion is functional — it creates the micro-reward that makes you want to complete the next task.
- Job-coded colours (orange for Canonical, blue for Drones) reduce cognitive load — scan and instantly know which context you're in.
- Dark background (#0A0E14) reduces eye strain. Off-white text (#E4E4E4) is easier to read than pure black on pure white.

---

## Intermediate State of Documents

"How will I manage intermediate states of edited documents without saving to DB all the time?"

**Don't manage it. Just save to DB.**

One user. PostgreSQL handles thousands of writes per second. A debounced autosave every 5 seconds of typing inactivity is maybe 100 extra writes per day. This is nothing. Don't add complexity (Redis caching, local-first sync, conflict resolution) to solve a problem that doesn't exist at your scale.

---

## Agent Accuracy for DB Updates

The LLM returns structured tool_use JSON. Your Python code validates and executes. DRF validation catches malformed payloads. Skill files improve accuracy over time via weekly diff analysis. This works. Full details in `specs/agent-to-django.md`.

---

## OpenClaw vs Direct API Calls

**Direct API calls. No framework.** OpenClaw wraps the same tool_use API you'd use directly. It adds a dependency and debugging surface for convenience you don't need. Your total agent code is ~500-800 lines of Python in the `intelligence` app. Full reasoning in `specs/context-and-evolution.md`.

---

## Design Inspirations

The webp images in `agents/design-inspirations/` are useful as mood boards. Extract the principles, don't pixel-copy:
- Dark backgrounds with high-contrast accent colours
- Card-based layouts with generous spacing
- Bold typography with clear hierarchy
- Progress visualizations (bars, circles, counters)
- Minimal text per card — icons and numbers do the heavy lifting

Apply these principles using the colour palette from agents.md.

---

## Supabase vs Self-Hosted

**Self-hosted from day one.** You need filesystem access for agents, and you're a single user. Self-hosted PostgreSQL on a VPS is simpler for this architecture. Full reasoning in `operations/deployment.md`.

---

## Finance: Envelope Pressure Criteria

The `EnvelopeWatchlist` rail only surfaces envelopes with a backend-computed `telescoping_notice`. It does not use frontend threshold math (e.g. remaining < 20%) and does not surface overspent envelopes.

Full reasoning in `product/features/finance.md`.

---

## Cost Summary

| Category | Monthly Estimate |
|----------|-----------------|
| Interactive LLM calls (50/day via Claude) | ~$20 |
| Scheduled LLM calls (briefings, reports, analysis) | ~$3 |
| Whisper transcription (10 min/day) | ~$2 |
| VPS (2 vCPU, 4 GB RAM) | ~$15 |
| Domain name | ~$1 |
| **Total** | **~$41/month** |

This is approximately what you'd pay for an indie SaaS tool. For a custom-built productivity system tuned exactly to your brain, worth it.
