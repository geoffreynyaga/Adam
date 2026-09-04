# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One user. A software engineer working in documentation at one employer and the CEO of a drone company at another, both simultaneously, with severe ADHD. There is no second audience, no team, no customer. Every design decision is for this person.

Two recurring situations drive the product:

- **Morning start.** Opens the app first thing to find out what the day actually requires. Needs orientation, not a report.
- **Depleted afternoon return.** Comes back mid-afternoon with executive function spent. Needs the smallest possible next action, not a fuller picture.

The job in both cases is the same: decide what to do next without having to hold the whole workload in working memory.

## Product Purpose

ADAM externalises executive function so the user can focus on doing rather than remembering. Tagline: "Outthink the Overwhelm."

It captures raw input (text, voice, Obsidian daily log), structures it into tasks, notes, people and metrics, and hands back a decision. Success is that the user opens it, gets one clear next action, and closes it. Success is not time spent in the app, completeness of the record, or how much of the workload is visible at once.

## Positioning

Two mechanisms a neighbouring productivity tool could not truthfully copy:

1. **Dual-job context is structural, not a tag.** Every task, note, interaction and metric belongs to exactly one of three contexts (`canonical`, `precision_drones`, `personal`). This taxonomy is non-negotiable and powers all analytics and the balance tracking between two simultaneous jobs.
2. **The system learns from the diff between what the AI drafted and what the user actually did.** Capture, Clarify, Act, Reflect, Improve. Corrections feed back into skill files and profiles under `media/`, so the model of this specific user sharpens over time.

## Operating Context

- Daily loop: Capture, Clarify, Act, Reflect, Improve.
- Input arrives from a text capture box, voice, browser capture, a CLI, and an Obsidian vault daily log.
- `media/` is the agent filesystem: skills, profiles, summaries and notes live there as markdown, shared between Django and the AI agents.
- The web client is a React SPA in `ui/`, bundled by webpack (`webpack --mode development --watch`) and served by Django from `ui/static/`. There is no dev server and no hot module replacement. Local instance runs on port 8000.
- A secondary Expo client exists in `NATIVE/`. It is not a design target; the web app leads and native follows.
- Real production data exists and local analysis runs against it.

## Capabilities and Constraints

Shipped surfaces: War Room dashboard, Tasks, Projects, Calendar, Focus timer, People, Metrics, Reports, Notes, Suggestions, Settings, Finance, GitHub, Chat, Singularity.

Domain terminology, used consistently in the interface:

- **Boss / villain.** The single hardest or most overdue task of the day, framed as an adversary. Framing always targets the task, never the person.
- **Threat brief.** The generated daily briefing.
- **Going stale.** Work that has sat untouched.
- **Job context.** One of `canonical`, `precision_drones`, `personal`.

Binding product constraints:

- No shame language anywhere in the interface. Never "you missed" or "you failed", in any wording.
- No emojis and no em-dashes in any user-facing copy.
- Task titles are imperative and start with a verb.
- `draft_message` never auto-sends; it returns text for review.
- Agent confidence below 0.7 calls `flag_for_review` before any primary tool.
- Never invent a metric. If the data does not exist, derive it or omit the feature.

Undecided, and not to be invented: a defeat or reward state for the boss mechanic, quick capture, emergency mode, streaks, and an AI coach card are all deferred with no committed design.

## Brand Commitments

- Name: ADAM. Tagline: "Outthink the Overwhelm."
- Voice is direct and terse. No niceties, no hedging, no filler.
- The product speaks in two registers: system copy that states facts, and a distinct informal voice that addresses the user directly. The second is used sparingly.
- Mascot artwork at `adam.svg` is the logo used for icon and splash.

## Evidence on Hand

- Real production data and a real Obsidian vault back the app. Screens render live user data, not fixtures.
- Dummy data, fixtures, stories and documentation examples must never carry real employer, partner, regulator, product or person names. Use invented substitutes and generic context labels.
- There are no customers, testimonials, benchmarks, pricing or case studies. Do not fabricate any.

## Product Principles

1. **One decision, not a full picture.** The interface exists to answer "what now". Showing everything is a failure mode, not thoroughness.
2. **Never lie to the user.** A label that does not match its data destroys the trust the whole product depends on, because the user cannot offload judgment to a system they have to double-check.
3. **Every rendered affordance works.** A styled control that does nothing teaches the user that the surface does not respond.
4. **The task is the adversary, never the user.** Pressure may be applied to work. It is never applied to the person, and there is always an exit.
5. **Derive or omit.** No invented metrics, no placeholder numbers, no features without backing data.

## Accessibility & Inclusion

ADHD-first, and binding on all new work:

- **Cognitive load is the primary constraint.** Minimise simultaneous decision points and visible options. Progressive disclosure over dense display.
- **No shame language**, per the product constraint above.
- **`prefers-reduced-motion` must be honoured.** Ambient, looping and peripheral motion must have a working off path. This is currently unimplemented across `ui/src` and is a known gap.

Contrast and keyboard operability are treated as ordinary quality concerns rather than binding gates, on the basis of a single known user. They are still real defects when they fail.
