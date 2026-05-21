# Academic Chaos + Task Nudge — Remaining Work

## Context
Priority label system renamed from P1-P5 to "Academic Chaos" theme tiers.
Boss-of-day replaces villain_level. TaskNudge is AI-generated per-task comment
from Haiku 4.5, refreshed daily at 07:00 EAT.

## Status: F1 model done, migration not yet run

---

## F1: TaskNudge model — MODELS DONE, MIGRATION PENDING

Model and admin added to `tasks/models.py` and `tasks/admin.py`.

Run migration (requires explicit user approval):
```
python manage.py makemigrations tasks
python manage.py migrate
```

---

## F2: Nudge generation service

Create `intelligence/services/nudge.py`:

- `compute_input_hash(task)` — sha256 of (title, ai_description, project title+description,
  deadline, status, priority, is_boss_of_day, estimated_minutes, urgency_state)
- `get_urgency_state(task)` — returns NudgeUrgencyState enum value
- `generate_nudge_for_task(task, force=False)` — main entry point:
  1. Compute urgency_state
  2. Compute input_hash
  3. If TaskNudge exists AND hash unchanged AND age < 24h AND not forced: return existing
  4. Else: call Haiku 4.5 with prompt (see below), validate, upsert TaskNudge
- Haiku prompt must include:
  - task title, ai_description, project title + description
  - deadline (human-readable), status, priority (with theme label e.g. "P2 Professor Problem"),
    is_boss_of_day, estimated_minutes (with shirt size), urgency_state
  - existing nudge body (so Haiku can decide keep vs rewrite — pass empty string if none)
- Validation: body max 200 chars, no shame language (no "you failed", "you missed", "you didn't")
- Fallback: if LLM fails, do NOT raise — return None silently (UI shows nothing)

---

## F3: API exposure

In `tasks/api/serializers.py`:
- `TaskListSerializer`: add `nudge` SerializerMethodField — returns `task.nudge.body` or `None`
  (use `hasattr` / `select_related('nudge')`)
- Same for `TaskDetailSerializer`

In `ui/src/api/tasks.api.ts`:
- Add `nudge?: string | null` to `ApiTask`
- Add `nudge?: string` to `Task` type in `ui/src/types/index.ts`
- Map in `adaptTask`

Same in `NATIVE/src/api/tasks.ts`.

---

## F4: Celery beat + on-create signal

In `tasks/tasks.py` (Celery tasks), add:
```python
@shared_task(name='tasks.refresh_nudges')
def refresh_nudges():
    """Refresh nudges for tasks overdue, due today, or due tomorrow."""
    from tasks.models import Task, TaskStatus
    from intelligence.services.nudge import generate_nudge_for_task
    from django.utils import timezone
    from datetime import timedelta

    now = timezone.now()
    tomorrow_end = (now + timedelta(days=1)).replace(hour=23, minute=59, second=59)
    tasks = Task.objects.filter(
        status=TaskStatus.ACTIVE,
        deadline__lte=tomorrow_end,
    ).select_related('project', 'nudge')
    for task in tasks:
        generate_nudge_for_task(task)
```

In `ADAM/settings/base.py` CELERY_BEAT_SCHEDULE, add:
```python
'refresh-nudges': {
    'task': 'tasks.refresh_nudges',
    'schedule': crontab(hour=4, minute=0),  # 07:00 EAT (UTC+3) every day
},
```

In `tasks/signals.py`, add a post_save signal for Task:
- On create (created=True): if deadline within 48h, queue `generate_nudge_for_task.delay(instance.pk)`
- On update: if deadline, title, priority, or is_boss_of_day changed: queue refresh

---

## F5: Frontend swap

In `ui/src/lib/taskThemes.ts`:
- Remove `comments: readonly string[]` from `ThemeTier` interface
- Remove all `comments: [...]` arrays from `TASK_THEMES`
- Remove `getComment()` function
- Remove `hashStringToIndex()` helper
- Keep: `getThemeTier`, `getShirtSize`, `shouldShowComment`

In `ui/src/types/index.ts`:
- Add `nudge?: string` to `Task` interface

In components that previously called `getComment(task)`:
- Replace with `task.nudge` (only render when `shouldShowComment(task)` AND `task.nudge`)

---

## F6: Backfill management command

Create `tasks/management/commands/backfill_task_nudges.py`:
- Query all active tasks with deadline overdue, today, or tomorrow
- Call `generate_nudge_for_task(task)` for each
- Print progress

Run once after migration:
```
python manage.py backfill_task_nudges
```

---

## Slice D: VillainCard + other components (Academic Chaos labels)

Remaining component changes after F5 lands (taskThemes no longer has comments):

### VillainCard.tsx
- `TaskMetaRow`: replace `P{task.priority}` (line 118) with `getThemeTier(task.priority).shortLabel`
- `FeaturedVillainCard`: change `task.villainLevel === 'boss'` (line 175) to `task.isBossOfDay`
- Add shirt-size chip in TaskMetaRow when `getShirtSize(task.estimatedMinutes)` non-null
- Add comment line between title and project when `shouldShowComment(task) && task.nudge`
- TimeRow: remove minutes display, just show countdown (shirt size is on the meta row)

### BossAlertCard.tsx
- Line ~111: replace `priority {task.priority} / 5` with theme label

### MissionBoard.tsx
- Line ~133: change `villainLevel === 'boss'` filter to `isBossOfDay`

### UrgentTaskCard.tsx
- Add shirt-size chip, theme label where applicable

### CapturePreview.tsx
- Show theme label in preview

### NewTaskPanel.tsx
- estimated_minutes input constrained 1-120, suggest Haiku value in placeholder

### Focus/VillainSelection.tsx
- Show theme label + shirt size

### WarRoom/index.tsx
- Lines 336, 342: change villainLevel filters to isBossOfDay

---

## Slice E: Boss-of-day toggle UI (task detail page)

In the task detail page / EditTaskPanel:
- Toggle button: "Set as Boss of Day" / "Clear Boss of Day"
- Uses `promoteToBossOfDay(id)` / `clearBossOfDay(id)` from `tasks.api.ts`
- Warn if already a boss exists (query `tasks.filter(isBossOfDay=True)` from cache)

---

## Known lint errors to fix (from `pnpm run lint`)

Two real errors blocked by other work, fix when touching those files:

1. `src/pages/WarRoom/CalendarPreview.tsx:19` — missing `end` in useQuery queryKey
   (`@tanstack/query/exhaustive-deps`)

2. `src/pages/WarRoom/index.tsx:43` — `useMemo` called conditionally
   (`react-hooks/rules-of-hooks` — real bug, conditional hook = wrong render order)
