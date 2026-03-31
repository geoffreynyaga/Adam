# Spec: Background Jobs and Scheduled Analysis

---

## Stack

Celery + Redis. Django-native. No Kafka.

Celery handles two things: **async tasks** (triggered by an event) and **periodic tasks** (cron-like schedules via Celery Beat).

---

## Async Tasks (Event-Driven)

| Task | Trigger | What It Does |
|------|---------|-------------|
| `process_capture` | New POST to `/capture/` | Sends raw input to AI router, gets structured result, dispatches actions |
| `transcribe_voice` | Voice recording uploaded | Sends audio to Whisper API, saves transcript, triggers `process_capture` |
| `generate_embedding` | Note created/updated | Generates pgvector embedding for the note content |
| `send_notification` | Notification scheduled | Delivers push notification via Expo push service |
| `sync_github` | Manual trigger or webhook | Polls GitHub API for PR/issue updates, saves to `GitHubPR`/`GitHubIssue` |
| `export_report` | User requests export | Generates formatted markdown, saves to `media/exports/` |

---

## Periodic Tasks (Celery Beat)

| Schedule | Task | What It Does |
|----------|------|-------------|
| Every morning at 6:45 AM | `generate_morning_briefing` | Queries tasks, calendar, stale items, people — generates the war room briefing and caches it |
| Every evening at 7:45 PM | `generate_evening_debrief` | Summarises the day's activity, computes metrics, prepares the debrief |
| Every 2 hours | `detect_drift` | Checks if user has been inactive, sends a gentle nudge notification if so |
| Every 6 hours | `poll_github` | Pulls latest PR/issue activity from GitHub API |
| Every 24 hours at midnight | `compute_daily_metrics` | Runs all 45 formulas from qwen-formulas.md, saves a PerformanceSnapshot |
| Every Sunday at 6 PM | `generate_weekly_report` | AI generates the weekly report, saves to media/summaries/ and media/exports/ |
| First of each month at 9 AM | `generate_monthly_summary` | AI reviews the month, updates behavioural profile, bumps skill versions if needed |
| First of each month at 9 AM | `remind_value_map` | Creates a notification to update the DOCPR value map Excel |
| Every Friday at 4 PM | `weekly_qa_prompt` | Sends the mandatory end-of-week Q&A notification |
| Every day at midnight | `cleanup_voice_files` | Deletes transcribed voice recordings older than 30 days from media/voice/ |
| Every day at midnight | `cleanup_location_data` | Deletes raw location data older than 90 days |

---

## Invoking Claude from Background Tasks

For heavier analysis (monthly summaries, skill file evolution, behavioural profile updates):

### The Approach: Python Function via Celery Task

Write a Python function that:
1. Reads relevant data from Django ORM
2. Reads relevant files from `media/`
3. Defines tools (structured output schemas) for the expected actions
4. Calls the Claude API directly (via `anthropic` Python SDK) with skill file + context + tools
5. Receives tool_use response — already valid JSON matching your schema
6. Validates via DRF serialiser (semantic checks)
7. Saves results to DB and/or writes markdown to `media/`

This runs as a normal Celery task. No shell-out. No argparse. No subprocess. It's just Python calling an API.

### Management Commands (For Manual / Ad-Hoc Runs)

For tasks you want to trigger manually from the terminal: create Django management commands under each app. Example: `python manage.py run_monthly_analysis`. These use the same logic as the Celery tasks but can be triggered independently. Also useful as a backup if Celery isn't running — cron on the VPS can call management commands directly.

**Do not invoke Claude Code (the CLI tool) from the server.** Claude Code is an interactive developer tool, not a server-side automation tool. Use the Anthropic API directly from Python. It's cheaper, faster, and you have full control over the prompt and response parsing.

---

## Cost of Scheduled Analysis

The expensive periodic tasks are the ones that call Claude:
- Morning briefing: ~2,000 tokens context + ~500 tokens response = ~$0.01
- Evening debrief: similar
- Weekly report: ~5,000 tokens context + ~2,000 response = ~$0.05
- Monthly summary: ~10,000 tokens + ~3,000 response = ~$0.10

Total scheduled LLM costs: roughly **$1-3/month**. This is negligible.
