# GitHub Integration

## What It Tracks

In the **Multipass repo** only:
- PRs labelled `documentation`
- PRs created by `@geoffreynyaga`

For both: new comments, review requests, status changes, stale detection.


## Sync Method

**Polling only — every hour** via `poll_github` Celery beat task.

No webhooks. The Multipass repo is on a company GitHub account where outbound webhooks to personal servers cannot be configured. Hourly polling is sufficient — PR review cycles don't move faster than that.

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
2. Repos to monitor configured in settings (list of `owner/repo` strings)
