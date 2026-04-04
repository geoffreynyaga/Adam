## Django Backend Plan

This plan intentionally does not copy the frontend dummy data shape. The backend should model domain ownership, lifecycle, and reporting needs independently of UI cards.

### App Boundaries

- `core`: shared domain primitives like fixed taxonomy and reusable mixins
- `accounts`: authentication and first-party user profile data only
- `people`: contacts and relationship tracking
- `tasks`: projects, tasks, dependencies, and task participants
- `focus`: focus sessions linked to tasks
- later: `notes`, `mood`, `capture`, `notifications`, `metrics`, `intelligence`, `integrations`

### First Rollout Slice

1. Keep the top-level job-context taxonomy fixed as `canonical`, `precision_drones`, `personal`.
2. Create `people.Contact` as a model distinct from auth users.
3. Add `people.Interaction` early because relationship tracking is part of the documented product, not an optional extra.
4. Keep tasks and focus for the next slice, after the identity and contact foundation is stable.

### Model Direction

#### accounts

- `User`: keep as custom auth model

#### people

- `Organisation`:
  - `created_by` — FK to AUTH_USER_MODEL (null=True) — set from request.user in perform_create

- `Contact`:
  - full name
  - optional handle
  - optional organisation
  - optional primary job context
  - relationship strength (0-100) default 0
  - last contact timestamp
  - notes ??? maybe not, since we have a notes app coming
  - active flag (for soft deletion?)
  - `created_by` — FK to AUTH_USER_MODEL (null=True) — set from request.user in perform_create

- `Interaction`:
"""
Stores a single relationship event for a contact.

An Interaction represents one meaningful touchpoint with a person, such as a
meeting, call, message, email, or an outreach attempt that received no response.
It exists so the system can preserve contact history, power the per-person
timeline, track follow-up obligations, and measure relationship health from real
activity rather than static contact data.

This model supports features like:
- showing the interaction timeline on a person's detail view
- calculating recency and frequency for relationship strength
- recording outreach effort even when there is no reply
- surfacing overdue follow-ups in the People and War Room views
- giving the app enough context to generate useful people-related reminders
"""
  - FK to contact
  - interaction type
  - sentiment
  - summary
  - occurred_at
  - follow_up_required
  - follow_up_at
  - optional job context
  - `created_by` — FK to AUTH_USER_MODEL (null=True) — set from request.user in perform_create


contact: ForeignKey because many interactions belong to one contact.
interaction_type: CharField with choices because the values are controlled and small.
sentiment: CharField with choices for the same reason.
summary: TextField because notes can vary in length.
occurred_at: DateTimeField because you care about actual event timing.
follow_up_required: BooleanField for explicit open-loop state.
follow_up_at: DateTimeField(null=True, blank=True) because not every interaction needs a follow-up.
effort_logged: derived from `interaction_type == NO_REPLY`, not stored as its own field.
job_context: CharField with choices because it should stay within your fixed three-context taxonomy.

### Design Decisions

- `accounts` should not store generic contacts.
- `people` should not reuse the auth user model.
- `family` should remain under `personal` as a tag/grouping, not a fourth top-level context.
- shared enums and reusable mixins should live in `core`.

### Discrepancies With Documented Target

- `core` now exists only for shared primitives like taxonomy and mixins, not for auth user ownership.
- The documented backend target includes many more apps than currently exist. This first slice only establishes identity/profile/contact foundations.
- The repo currently has no task, focus, mood, capture, metrics, notifications, intelligence, integrations, or notes backend apps yet.
- The UI already assumes rich task/focus/mood structures, but the backend should not mirror those UI payloads directly.

### Next Planned Slice

#### tasks

- `Project` (serves as epic):
  - `title` — CharField
  - `description` — TextField(blank=True)
  - `job_context` — CharField(choices) from core taxonomy
  - `status` — CharField(choices: active, completed, archived) default active
  - `start_date` — DateField(null=True, blank=True)
  - `deadline` — DateTimeField(null=True, blank=True)
  - `created_by` - FK to user model
  - `created_at` — auto
  - `updated_at` — auto

- `Task`:
  - `project` — ForeignKey(Project, null=True, blank=True, on_delete=SET_NULL) — standalone tasks allowed
  - `title` — CharField
  - `priority` — PositiveSmallIntegerField(choices 1–5)
  - `collaborators` — ManyToManyField(people.Contact, blank=True)
  - `source` — InteractionType from people.models CharField(choices: github, gmail, meet, mattermost, calendar, manual) default manual
  - `villain_level` — computed `@property` from priority (1–2 → boss, 3 → elite, 4–5 → minion); not stored
  - `deadline` — DateTimeField(null=True, blank=True)
  - `estimated_minutes` — PositiveIntegerField(default=0)
  - `actual_minutes` — PositiveIntegerField(null=True, blank=True) calculated later
  - `status` — CharField(choices: active, completed, snoozed, stale) default active
  - `created_at` — auto
  - `completed_at` — DateTimeField(null=True, blank=True)
  - `created_by` - FK to user model

Notes:
- `Task.project` is FK not M2M; a task belongs to at most one project.
- `job_context` is required on Task even for standalone tasks — every record must map to the three-context taxonomy.
- No separate Tag model until there is a clear cross-entity tagging need.
- `TaskDependency` and `TaskParticipant` dropped from this slice — no UI requires them yet.
- `FocusSession` deferred to its own slice after tasks are stable.
- Celery files across all apps use `jobs.py` not `tasks.py` to avoid collision with the `tasks` app name. Autodiscover must set `related_name='jobs'`.

### Status

This file is the plan only. No backend implementation should be inferred from it until you explicitly ask for code changes.