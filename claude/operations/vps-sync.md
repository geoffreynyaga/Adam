# VPS Sync — Local Claude Analysis & Notes

Two distinct sync concerns. They are solved differently and should never be conflated.

---

## 1. Local Claude Analysis Against Prod Data

### The Problem

Claude Code runs locally. The real database lives on the VPS. Claude needs real data to do useful analysis (daily log processing, pattern detection, drafting). Running Claude Code on the VPS is not an option — cost, complexity, and it's unnecessary.

### The Solution: API as the Interface

The prod Django API is the only bridge. Claude never touches the VPS database directly.

```
[VPS — always on]                     [Local machine — on demand]
  Django + PostgreSQL
  Celery cron jobs
                        <── GET ───   scripts/fetch_context.py
  /api/tasks/
  /api/people/contacts/
  /api/notes/recent/
  /api/accounts/me/
                        ─── POST ──>  Claude Code tool calls
  /api/tasks/create/
  /api/capture/
  /api/notes/
```

### Step-by-Step Flow

**Step 1: Pull context from prod**

```bash
python scripts/fetch_context.py --output media/context/today.json
```

This script calls the prod API with your auth token and writes a single JSON file with:
- Active and stale tasks
- Recent notes (last 7 days)
- Contacts with overdue follow-ups
- Last 3 mood entries
- Open GitHub PRs

**Step 2: Run Claude Code locally**

Claude reads `media/context/today.json` as grounding context, reads your daily Obsidian log (or voice transcript), and makes tool calls.

Tool calls are HTTP POSTs to the prod API — not local. Claude does not write to any local database.

**Step 3: Results land on prod**

The prod DB is updated. The next time you open the web app or mobile app, everything is there.

### Auth

`fetch_context.py` uses a long-lived API token stored in your local `.env` as `PROD_API_TOKEN`. The same token is used by Claude's tool calls when POSTing results back.

### What VPS Crons Still Handle (No Claude Needed)

These run on the VPS independently and do not require local involvement:

| Cron | Schedule | What it does |
|------|----------|--------------|
| `poll_github` | Every hour | Fetch PR/issue updates from GitHub API |
| Stale task detection | Every 6 hours | Flag tasks with no activity, surface in War Room |
| Follow-up reminders | Daily 9 AM | Check contacts with overdue follow-ups, create notifications |
| Weekly PR summary | Sunday 6 PM | Aggregate GitHub activity into a summary record |

Claude is the **analysis and intelligence** layer. VPS crons are the **mechanical polling** layer. They never need to meet.

### Context Script — What to Fetch

Keep `fetch_context.py` lean. Only pull what Claude actually needs for the session type:

```python
ENDPOINTS = {
    'tasks':    '/api/tasks/?status=active',
    'stale':    '/api/tasks/?status=stale',
    'contacts': '/api/people/contacts/',
    'notes':    '/api/notes/?days=7',
    'mood':     '/api/mood/?limit=3',
    'me':       '/api/accounts/me/',
}
```

Total payload should stay under ~50KB. If it grows beyond that, add query param filters to narrow the window.

---

## 2. Notes Sync (Offline-First + S3)

### The Problem

Notes are written offline (locally, in Obsidian or the app). They need to end up on S3 (prod file storage) and be indexed by Django so the web/mobile app can access them. The local PostgreSQL DB must not need to mirror prod — that way lies madness.

### The Solution: S3 as Content Truth, DB as Index Only

```
[Local machine]              [S3 Bucket]               [VPS Django]
  media/notes/               notes/                     DB: notes table
    canonical/    ──sync──>    canonical/    ──index──>   id, s3_key,
    precision_drones/           precision_drones/          title,
    personal/                   personal/                  job_context,
                                                           word_count,
                                                           updated_at
                                                           (NO content)
```

The Django DB **never stores note content**. It stores only the index (metadata + S3 key). Content lives in S3 exclusively. The local `media/notes/` folder mirrors the S3 key structure exactly.

### File Naming Convention

```
media/notes/{job_context}/{yyyy-mm-dd}-{slug}.md

Examples:
  media/notes/canonical/2026-04-04-multipass-pr-review.md
  media/notes/precision_drones/2026-04-04-kcaa-memo-draft.md
  media/notes/personal/2026-04-04-weekly-review.md
```

The path is the taxonomy. No database lookup needed to understand what a file is about.

### Sync Command

```bash
# Push local changes to S3
aws s3 sync media/notes/ s3://{BUCKET}/notes/ --delete

# Pull S3 changes to local (e.g. notes created via web app)
aws s3 sync s3://{BUCKET}/notes/ media/notes/
```

Run this manually before a Claude analysis session and after writing locally. A simple shell alias works:

```bash
alias notes-push="aws s3 sync media/notes/ s3://$NOTES_BUCKET/notes/ --delete"
alias notes-pull="aws s3 sync s3://$NOTES_BUCKET/notes/ media/notes/"
```

### Re-indexing Django After Sync

After pushing to S3, Django needs to update its index. One management command handles this:

```bash
# Run on VPS after S3 sync, or trigger via API call
python manage.py index_notes
```

This command scans the S3 bucket, compares against the DB index, and upserts any changed/new records. It is fully idempotent — safe to run multiple times.

Alternatively, trigger it via a POST to a protected endpoint after the S3 sync:

```bash
curl -X POST https://yourdomain.com/api/notes/reindex/ \
  -H "Authorization: Token $PROD_API_TOKEN"
```

### Conflict Resolution

Last-write-wins based on S3 `LastModified`. Single user — this is sufficient. If you edit the same note on the web and locally while offline, the last sync wins. This is acceptable.

### Local Dev Setup

Local Django points `NOTES_S3_BUCKET` to the same prod bucket (read-only for dev, or a separate dev bucket). A fresh local environment runs:

```bash
aws s3 sync s3://$NOTES_BUCKET/notes/ media/notes/   # pull all notes
python manage.py index_notes                           # rebuild index from S3
```

No DB dump needed. The notes table is rebuilt from S3 in under a minute.

---

## Summary

| Concern | Source of Truth | Sync Direction | Trigger |
|---------|----------------|----------------|---------|
| Task / people / mood data | Prod PostgreSQL | Pull via API for context, Push via API for results | Manual (before/after Claude session) |
| Note content | S3 | Bidirectional file sync | Manual (`notes-push` / `notes-pull`) |
| Note index (metadata) | Prod PostgreSQL (derived) | S3 → DB (one-way rebuild) | After S3 push (`index_notes`) |
| GitHub PR status | GitHub API | GitHub → Prod DB | VPS cron, hourly |
