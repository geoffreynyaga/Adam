# Spec: Project Structure

The monorepo lives at the root. Three major directories: `server/` (Django), `ui/` (React web, bundled by webpack, served by Django), and `native/` (Expo mobile app). The Django `media/` directory doubles as the filesystem for all markdown-based AI artifacts — skills, notes, summaries, behavioural profiles — so that both agents and Django have direct filesystem access to them.

---

## Top-Level Layout

```
nyaga/
├── server/                     # Django project root
│   ├── nyaga/                  # Django project settings module
│   │   ├── settings/
│   │   │   ├── base.py
│   │   │   ├── development.py
│   │   │   └── production.py
│   │   ├── urls.py
│   │   ├── celery.py
│   │   └── wsgi.py
│   │
│   ├── core/                   # Shared models, utils, base classes
│   ├── tasks/                  # Django app: task CRUD, tagging, villain system
│   ├── capture/                # Django app: ingestion endpoint, voice/text/link intake
│   ├── people/                 # Django app: relationship tracker, contacts, interactions
│   ├── focus/                  # Django app: focus sessions, timer logs, distraction tracking
│   ├── mood/                   # Django app: mood/energy logs, pattern detection queries
│   ├── metrics/                # Django app: performance calculations, gamification, streaks
│   ├── notifications/          # Django app: notification scheduling, delivery, preferences
│   ├── intelligence/           # Django app: AI router, LLM calls, skill loading, RAG queries
│   ├── integrations/           # Django app: GitHub, JIRA, Calendar webhook receivers
│   ├── notes/                  # Django app: note CRUD, obsidian sync, web editor support
│   │
│   ├── media/                  # MEDIA_ROOT — agent-accessible filesystem
│   │   ├── skills/             # AI skill prompts (markdown)
│   │   ├── profiles/           # User behavioural profile (markdown + JSON sidecar)
│   │   ├── summaries/          # Daily/weekly/monthly AI-generated summaries
│   │   ├── notes/              # User notes (markdown), clustered by tag
│   │   ├── drafts/             # In-progress documents, unsaved edits
│   │   ├── exports/            # Generated Google Doc exports, PDFs
│   │   ├── voice/              # Temporary voice recordings pre-transcription
│   │   └── archive/            # Old skill versions, past monthly summaries
│   │
│   ├── static/                 # Collected static files (WhiteNoise serves these)
│   ├── templates/              # Django templates (minimal — just the React shell)
│   ├── manage.py
│   └── requirements.txt
│
├── ui/                         # React web application
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── services/           # API client, auth, websocket
│   │   ├── styles/
│   │   └── index.js
│   ├── public/
│   ├── webpack.config.js
│   └── package.json
│
├── native/                     # Expo (React Native) mobile app
│   ├── src/
│   │   ├── components/
│   │   ├── screens/
│   │   ├── hooks/
│   │   ├── services/           # API client, auth, voice, location
│   │   ├── navigation/
│   │   └── theme/
│   ├── app.json
│   └── package.json
│
├── agents.md                   # Master blueprint (the source of truth)
├── specs/                      # This directory — implementation specs
├── docker-compose.yml          # Dev: postgres, redis, django, webpack
└── README.md
```

---

## Why This Shape

**`server/` is a standalone Django project.** It has its own requirements.txt and manage.py. It runs independently. The React app and Expo app are API consumers — they never import from each other.

**`ui/` builds into `server/static/`.** Webpack compiles the React app and outputs the bundle into Django's static directory. Django serves it via a single template (a shell HTML file that loads the React bundle). In production, WhiteNoise serves the static assets. There is no separate Node server.

**`native/` is completely independent.** It connects to the same Django API as `ui/` but shares no code with it. It is built and deployed separately via Expo EAS.

**`media/` is the bridge between Django and AI agents.** Django reads/writes markdown files here. AI agents (invoked via Celery tasks or CLI) also read/write here. This is deliberate — the filesystem is the shared interface between your Python backend and LLM-driven processes. In production on a VPS, the agent process and Django share the same disk, so agents can traverse folders directly without API calls for markdown content.

---

## Django Apps — Responsibilities

| App | Owns | Does Not Own |
|-----|------|-------------|
| `core` | Base models, shared mixins, tag enums, user profile | Nothing domain-specific |
| `tasks` | Task model, villain assignment, priority, deadlines, completion | Focus sessions (that's `focus`) |
| `capture` | The `/capture/` ingestion endpoint, raw input parsing, routing to AI | Task storage (that's `tasks`) |
| `people` | Contact model, interaction logs, sentiment, relationship strength | Notification delivery |
| `focus` | Focus session model, timer logs, distraction entries, session reports | Task CRUD |
| `mood` | Mood/energy log model, pattern queries, correlation calculations | AI inference |
| `metrics` | All formula calculations (from qwen-formulas.md), gamification points, streaks, badges, EF debt score | Raw data collection |
| `notifications` | Notification model, scheduling, delivery (push + in-app), quiet hours, adaptive frequency | Content generation (AI does that) |
| `intelligence` | AI router, skill file loading from media/, LLM API calls, RAG retrieval, response parsing, action dispatch | Data storage (delegates to other apps) |
| `integrations` | GitHub polling, JIRA sync, calendar read, webhook receivers | None of the core domain |
| `notes` | Note model, markdown storage, tagging, linking, Obsidian sync | AI summarisation |

---

## The media/ Directory — Detailed Structure

This is covered in depth in `specs/markdown-filesystem.md`, but the key principle: **the folder path IS the taxonomy.** An agent looking for relationship-related context reads `media/notes/people/`. An agent updating your tone profile reads `media/profiles/`. An agent loading a skill reads `media/skills/messaging.md`. No database lookup required for file discovery — the folder structure is self-documenting.

---

## What Shares Code, What Doesn't

- `ui/` and `native/` do NOT share components. They look similar but mobile and web UX diverge too much for shared code to be worth the abstraction cost. If you find yourself copying a lot, extract a shared `packages/shared/` later. Not now.
- `server/` Django apps share code via `core/` only. No circular imports between apps. If `tasks` needs to notify, it calls `notifications.services.send()` — a thin service layer, not a direct model import.
- The `media/` filesystem is the only shared state between Django and agent processes. Agents never touch the database directly — they read files from `media/` and POST results back to Django API endpoints.
