# Spec: Django Backend

---

## Django Apps Overview

Eleven apps. Each is a small, focused domain. Models are intentionally listed here by name only — Sonnet fills in the fields, relations, and migrations.

### core
- `UserProfile` — extends Django User. ADHD settings, home/work coordinates, timezone, preferences JSONB.
- `Tag` — the universal tagging system. Every model that needs tags uses a ManyToMany to this.
- Base mixins: `TimestampedMixin`, `TaggableMixin`, `JobContextMixin` (canonical / precision_drones / personal).

### tasks
- `Project` — title, description, job_context, status (active/completed/expired/archived), start_date, end_date, completed_at, notes_path, created_by FK. Active projects whose end_date has passed auto-flip to `expired` on save.
- `Task` — FK to Project (nullable for standalone tasks), title, priority (1–5, 1 = highest), job_context, collaborators M2M to people.Contact, source (github/gmail/meet/mattermost/calendar/manual), deadline, estimated_minutes (1–120), actual_minutes, status (active/completed/snoozed/stale), `is_boss_of_day` boolean, `is_high_stakes` boolean, created_by FK, completed_at.
- Theme labels (Einstein Problem / Professor Problem / etc) are derived client-side from `priority`. The backend stores only the integer — no `villain_level` field or property.
- `is_boss_of_day` gates the dramatic full-width boss card. Max one True per user at a time (enforced in `Task.save()`); auto-clears at local midnight via Celery beat and on task completion.
- Celery tasks live in `tasks/tasks.py`.

### capture
- `RawCapture` — the raw text/voice/link submitted by the user. Stored before AI processing. Fields: raw_text, input_type (text/voice/link/webhook), source (chat/siri/widget), processed (bool).
- No other models. This app is a thin intake layer. It saves the raw input, sends it to `intelligence` for processing, and that's it.

### people
- `Contact` — name, email, phone, organisation, relationship_strength (0-100), last_contact_date, job_context.
- `Interaction` — FK to Contact. Type (meeting/call/message/email), sentiment (positive/neutral/negative), notes, follow_up_required, follow_up_date, effort_logged (bool — did you try and fail to reach them?).

### focus
- `FocusSession` — FK to Task (optional). planned_duration, actual_duration, started_at, ended_at, distractions JSONB, completed (bool), villain_damage_dealt.

### mood
- `MoodLog` — mood_score (1-5), energy_level (1-5), notes, location_context (home/work/other), tags, logged_at.

### metrics
- `PerformanceSnapshot` — computed daily/weekly/monthly. Stores all 45 metric values from qwen-formulas.md as JSONB. Period (daily/weekly/monthly), computed_at.
- `GamificationState` — current_level, total_xp, current_streak, longest_streak, badges JSONB.
- `Achievement` — type, name, description, earned_at.

### notifications
- `Notification` — user, type (briefing/nudge/reminder/drift/review), title, body, scheduled_for, delivered_at, status (pending/delivered/snoozed/dismissed/acted), actions JSONB (snooze/done/reschedule).
- `NotificationPreference` — quiet_hours_start, quiet_hours_end, per-category mute flags, adaptive_frequency JSONB (tracks engagement rates).

### intelligence
- `AIInteraction` — the core log. session_id, input_type, context_tags, topic, user_message, ai_response, actions_taken JSONB, confidence, model_used, tokens_used, cost, mood_at_time, location_context.
- `SkillFileVersion` — skill_name, version_number, file_path (relative to media/skills/), active (bool), created_at.
- No other models. This app is the bridge between Django and LLM APIs. It loads skill files from `media/skills/`, constructs prompts, calls the LLM, parses the response, and dispatches actions to other apps.

### integrations
- `GitHubPR` — repo, pr_number, title, status, last_activity, is_stale, labels JSONB.
- `GitHubIssue` — repo, issue_number, title, status, labels JSONB.
- `JIRATicket` — key, summary, status, epic, last_synced.
- `CalendarEvent` — title, start, end, source (google/apple/nyaga), is_nyaga_created.

### notes
- `Note` — title, content (markdown TEXT), tags, linked_tasks M2M, source (manual/obsidian/apple_notes/ai_generated), embedding (pgvector), file_path (relative to media/notes/).

---

## API Surface

All endpoints are under `/api/v1/`. Authentication is JWT (access + refresh tokens). Rate limiting at 100 req/min.

### Standard REST Endpoints

Every domain model gets standard CRUD: `GET /list`, `POST /create`, `GET /:id`, `PATCH /:id`, `DELETE /:id`.

### Special Endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/v1/capture/` | POST | The main ingestion point. Accepts raw text, voice transcript, or link. Triggers AI processing. |
| `/api/v1/ai/chat/` | POST | Direct chat with the AI companion. Sends user message + context, returns AI response + actions. |
| `/api/v1/ai/summarise/` | POST | Request a summary (day/week/month). AI reads from DB + media/ and generates. |
| `/api/v1/ai/suggest/` | POST | Request action suggestions. AI returns prioritised next actions. |
| `/api/v1/tasks/:id/complete/` | POST | Marks task complete, triggers XP calculation, celebration, and follow-up checks. |
| `/api/v1/focus/start/` | POST | Starts a focus session. Returns session ID. |
| `/api/v1/focus/:id/end/` | POST | Ends session, logs actual time, calculates villain damage. |
| `/api/v1/mood/log/` | POST | Quick mood/energy log. Minimal fields. |
| `/api/v1/metrics/dashboard/` | GET | Returns current performance snapshot, gamification state, EF debt score. |
| `/api/v1/metrics/report/` | GET | Returns weekly/monthly report data. Accepts period param. |
| `/api/v1/daily/morning/` | GET | Generates the morning war room briefing. |
| `/api/v1/daily/evening/` | GET | Generates the evening debrief. |
| `/api/v1/people/:id/interactions/` | GET/POST | Interaction history for a contact. |
| `/api/v1/notifications/preferences/` | GET/PATCH | Notification settings. |
| `/api/v1/integrations/github/webhook/` | POST | GitHub webhook receiver. |
| `/api/v1/integrations/sync/` | POST | Manually trigger GitHub/JIRA sync. |
| `/api/v1/notes/search/` | POST | Semantic search across notes via pgvector. |
| `/api/v1/export/google-doc/` | POST | Generates a formatted export and saves to media/exports/. |

---

## WhiteNoise and Static Files

In production, Django serves all static files via WhiteNoise. No Nginx for static assets. No S3.

- `ui/` webpack build outputs to `server/static/ui/`
- `collectstatic` gathers everything into `server/staticfiles/`
- WhiteNoise serves from `staticfiles/` with compression and cache headers
- `media/` is NOT served by WhiteNoise — it stays on disk, accessed directly by Django views (for downloads/exports) and by agent processes (for reading/writing markdown)

This means in production on a VPS: Django process, Celery workers, and agent scripts all share the same filesystem. Media files are local. No S3 latency. No external storage dependency. Simple.

---

## Settings Split

- `base.py` — shared config: installed apps, middleware, database, REST framework, Celery, pgvector
- `development.py` — DEBUG=True, local postgres, console email backend, CORS allow all
- `production.py` — DEBUG=False, WhiteNoise, secure cookies, ALLOWED_HOSTS from env, Sentry

---

## Database

PostgreSQL 16 with pgvector extension. Single database. Django connects to it. pgvector provides the `embedding` field on the `Note` model and on `AIInteraction` for RAG retrieval.

Indexes: GIN on all JSONB fields, GIN on tag arrays, standard B-tree on status + deadline combos, HNSW or IVFFlat on pgvector embedding columns.

---

## Intermediate State / Unsaved Edits

Your concern about saving to DB too frequently: don't worry about it. At your scale (one user, 50 interactions/day), writing to Postgres on every action is negligible. There is no performance concern. The only place where intermediate state matters is the web note editor — for that, use a simple autosave (debounced PATCH to `/api/v1/notes/:id/` every 5 seconds of inactivity). The markdown file in `media/notes/` gets updated on save. That's it. No Redis caching needed for draft state. No websocket sync for single-user. Just autosave.
