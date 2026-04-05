# Tech Stack

Full stack with rationale. These decisions are final for MVP — don't revisit without a strong reason.

---

## Stack Summary

| Layer | Technology | Why |
|-------|-----------|-----|
| Mobile | Expo (React Native) — iOS + Android | Managed workflow, single codebase, Expo push notifications |
| Web | React (webpack) + Django Templates shell | SPA in `ui/`, served by Django |
| Backend API | Django 5.x + Django REST Framework | ORM, admin, Celery integration, mature ecosystem |
| Database | PostgreSQL 16 + pgvector | Self-hosted, one DB for everything, semantic search |
| Cache / Queue | Redis + Celery | Django-native, simple, sufficient at this scale |
| AI | Direct LLM APIs (Claude, GPT-4o Mini, Gemini Flash) | Full control, easy debugging, predictable cost |
| Voice | Whisper API (server-side) + Expo Speech (on-device) | Two tiers: fast on-device + high-accuracy server |
| File Storage | Local disk (`media/` on VPS) | Agents need filesystem access; no S3 needed at this scale |
| Real-time | Django Channels (WebSockets) | Chat interface, live updates |
| Maps | React Native Maps | Relationship mind map, location heatmaps |
| Animations | Lottie | Celebration effects, level-ups |
| Reverse proxy | Caddy | Auto HTTPS via Let's Encrypt, simpler than Nginx |

---

## Backend: Django

**Why Django over FastAPI / Go / Node:**
- ORM handles all the complex relational queries without raw SQL
- Admin panel for debugging and manual data inspection during development
- Django REST Framework is battle-tested for exactly this kind of CRUD + AI actions API
- Celery integration is first-class — no adapters needed
- Massive ecosystem and documentation for a solo builder

**App structure** (see `architecture/django-apps.md` for details):
`core`, `tasks`, `capture`, `people`, `focus`, `mood`, `metrics`, `notifications`, `intelligence`, `integrations`, `notes`

**Django Channels** for WebSockets (AI chat real-time streaming, live task updates).

---

## Database: PostgreSQL + pgvector

**Self-hosted from day one.** No Supabase. Reasons:
- Agents need filesystem access to `media/` — they run on the same machine as Django
- Celery workers need to be on the same machine
- PostgreSQL operations burden is minimal for a single-user app
- You own your data entirely

**pgvector** for semantic search on notes, summaries, and meeting transcripts. Runs inside PostgreSQL — no separate vector DB.

**Scale reality check:** 50 interactions/day × 10 years = ~182,500 records. PostgreSQL handles orders of magnitude more.

---

## AI: Direct LLM APIs

**No OpenClaw. No LangChain.** Direct API calls with:
- `anthropic` SDK (Claude Sonnet for complex reasoning, Claude Haiku for quick tasks)
- `openai` SDK (GPT-4o Mini for routing, cheap intent classification)
- Tool use / structured output for all LLM → DB writes
- Skill-based markdown files in `media/skills/` loaded per-context

**Multi-provider strategy:**

| Use case | Model | Why |
|----------|-------|-----|
| Complex reasoning, nuanced responses | Claude Sonnet | Best quality |
| Quick routing, simple classification | GPT-4o Mini | Low latency, cheap |
| Long context (document analysis) | Claude with 200K context | Large windows |
| Voice transcription | Whisper API | Best STT accuracy |
| Privacy-sensitive / offline fallback | Ollama (local Llama) | Zero cost, on-device |

**Cost:** ~$23/month total ($20 interactive + $3 scheduled). See `agents/context-evolution.md`.

**Internal intelligence app structure** (`server/intelligence/`):
- `tools.py` — all tool definitions as JSON schemas
- `router.py` — classifies intent (GPT-4o Mini), selects tools and skill files
- `handlers.py` — one function per skill area
- `dispatch.py` — takes tool_use output, validates via DRF, executes, logs
- `retry.py` — retry-with-error-feedback (max 1 retry)
- `context.py` — builds context window (skill file + RAG + recent messages + tool defs)
- `services.py` — thin wrappers for other Django apps

---

## Frontend: React Web

React SPA bundled by webpack. Entry at `ui/src/index.js`, output to `server/static/ui/`.

- Dev server: webpack-dev-server port 3000, proxies `/api/*` to Django port 8000
- Production: single webpack build, WhiteNoise serves from Django
- Not shared with Expo — different UX (web = full-width + keyboard, mobile = bottom tabs + swipe + FAB)
- Note editor: Tiptap/Milkdown-based rich markdown editor, auto-save every 5 seconds

---

## Mobile: Expo

Standard Expo managed workflow. Hits the same Django REST API.

- EAS Build for iOS/Android distribution
- OTA updates for JS-only changes (no app store review)
- No ejecting unless absolutely necessary
- Offline mode: Phase 3 (local SQLite queue)

**Key native integrations:**
- `@react-native-voice/voice` for voice input
- Expo Notifications (Firebase/APNs) with action buttons
- Expo Location (opt-in only, foreground only)

---

## Background Jobs: Celery + Redis

Not Kafka. Celery + Redis is the right tool at this scale.

See `integrations/background-jobs.md` for the full schedule.

---

## Deployment: VPS

One Ubuntu 24.04 LTS VPS, systemd services, no Docker in production.

See `operations/deployment.md` for full setup.
