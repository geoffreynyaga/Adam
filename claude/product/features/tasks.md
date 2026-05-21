# Task System

## Task Model

Every task has:

| Field | Type | Notes |
|-------|------|-------|
| `title` | string | Required |
| `priority` | integer 1-5 | 1 = highest, 5 = lowest, default 3 |
| `job_context` | enum | `canonical`, `precision_drones`, `personal` |
| `deadline` | date | Optional |
| `tags` | array | meeting, PR, email, issue, reminder, family, response, etc. |
| `villain_level` | enum | `normal` or `boss` |
| `estimated_minutes` | integer | For task estimation accuracy metric |
| `actual_minutes` | integer | Set on completion |
| `status` | enum | `active`, `completed`, `snoozed`, `stale` |
| `created_at` | datetime | |
| `completed_at` | datetime | Set on completion |

## The Villain System

Tasks are framed as enemies to defeat. This is expressed in **copy and language only** — not in the visual design.

- A task is a "villain"
- The hardest task of the day is "The Boss"
- Completing a task is "Villain Defeated"
- The focus timer "deals damage" to the villain over time
- Progress bars show damage dealt (thin, 2-3px, gray → job-context color)

The framing works because it triggers the dopamine response needed to initiate action on tasks the ADHD brain wants to avoid. The game mechanic is in the language; the UI remains calm and minimal.

## Boss Task

One task per day (or none) is designated "The Boss":
- `villain_level: boss`
- Displayed with bold text + red dot indicator (`#DC2626`)
- Completing it triggers a slightly larger celebration moment
- The Now Card prioritises the boss task when one exists

## The Now Card

The home screen's primary element. Shows:
- Current/top-priority task
- Job-context left border (4px, muted color)
- Thin progress bar
- Estimated time
- "Attack this villain" / "Start Focus" button (full-width)

Only one Now Card. Everything else is secondary.

## Stale Items

A task becomes stale after 3 days without interaction. Stale tasks:
- Appear in the "Stale Items" collapsible section on the War Room
- Shown with amber text color + small indicator
- Have one-tap "Ping," "Reschedule," or "Archive" actions

## Build Order

1. Task CRUD (create, read, update, complete, snooze)
2. Priority and job_context filtering
3. Stale detection logic
4. Villain framing in UI copy
5. Boss task designation
6. Progress bar tied to focus session time
