# GitHub Integration

## What It Tracks

In the **Multipass repo** only:
- PRs labelled `documentation`
- PRs created by `@geoffreynyaga`

For both: new comments, review requests, status changes, stale detection.

Other repos (ADSys, authd, WSL) are not monitored automatically. Add them to the repo list in settings if needed.

## Sync Methods

**Webhooks (real-time):** GitHub webhook → `POST /api/v1/integrations/github/webhook/` → Celery `sync_github` task. Handles: PR comments, review requests, issue state changes.

**Polling (fallback):** `poll_github` Celery task runs every 6 hours. Catches anything missed by webhooks.

## Data Model

`GitHubPR` and `GitHubIssue` models in the `integrations` Django app:
- `repo`, `number`, `title`, `url`, `status`, `last_activity_at`, `linked_task_id`

## Stale Item Detection

If `last_activity_at` > 3 days ago and status is not `closed/merged`:
- Flag as stale
- Show in War Room "Stale Items" section
- Generate follow-up nudge notification

## Weekly PR Summary Report

Generated Sunday 6 PM by `generate_weekly_report` Celery task:
- PRs merged this week
- Issues closed
- Reviews given
- Still-open items with staleness indicators

## Linking to Tasks

PRs and issues can be linked to tasks via `linked_task_id`. When a PR is merged, the linked task can be auto-completed (with user confirmation — not automatic).

## Setup

1. GitHub Personal Access Token stored in `.env` as `GITHUB_TOKEN`
2. Webhook secret stored as `GITHUB_WEBHOOK_SECRET`
3. Repos to monitor configured in settings (list of `owner/repo` strings)
