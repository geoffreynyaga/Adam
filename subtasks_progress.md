# Task Reframe Progress Tracker

Source of truth for spec: `subtasks.md`. This file tracks what's done, in-flight, and queued. Update as commits land.

Legend: `[x]` done · `[~]` in progress · `[ ]` not started · `[-]` deferred / explicitly skipped

---

## Feature 1: Framing Changes  ·  STATUS: SHIPPED

Commits: `d253878` → `2850bbb` on `main`.

- [x] **Step 1** — Add `next_action`, `snoozed_until`, `deferred_until` fields to `Task` (model, admin, migration `0006_*`). `d253878`
- [x] **Step 2** — Serializer + queryset wiring; hide future-dated tasks from default list; `?include_hidden=1` escape hatch; tests. `ce76b42`
- [x] **Step 3** — Frontend types + API client (web + NATIVE). `c5ab351`
- [x] **Step 4** — Card render: `next_action` as primary slot (`UrgentTaskCard`, `MissionBoard`, NATIVE `TaskDetailSheet`). `fda9846`
- [x] **Step 5** — Hide aging badges in focus context. Folded into Step 6.
- [x] **Step 6** — Single-card focus carousel replaces `VillainSelection`. `07859a3`
- [x] **Step 7** — Wire "Not today" snooze on web + NATIVE. `2850bbb`

Verification still owed: manual click-through of the focus carousel + admin-set `next_action` smoke. Tests green.

---

## Feature 2: Defer-to-Date  ·  STATUS: SHIPPED

Commits: `4a97e88` → `acddfa8` on `main`.

- [x] **Step 1** — Backend `?filter=deferred` query param + test. `4a97e88`
- [x] **Step 2** — Frontend API helpers (`deferUntil`, `bringBackNow`, `getDeferredTasks`) + `lib/deferDates.ts` chip presets. NATIVE mirror. `bef1f0d`
- [x] **Step 3** — Focus view: enable Defer button, chip popover (Tomorrow / Friday / Next Monday / Pick date). `07118c9`
- [x] **Step 4** — `EditTaskPanel` (web sidebar): Defer + Bring-back actions. `0d9ad93`
- [x] **Step 5** — NATIVE `TaskDetailSheet`: Defer + Bring-back actions. `8b84543`
- [x] **Step 6** — Active/Deferred toggle on `Tasks` page (uses `?filter=deferred`). `acddfa8`

Verification still owed: manual click-through of defer chips on web + NATIVE, confirm bring-back surfaces in active list after toggle, hover-menu defer on `MissionBoard` rows intentionally deferred to follow-up.

---

## Feature 3: Subtasks  ·  STATUS: SHIPPED

Commits: `c2e5b9a` → `fb5b560` on `main`.

- [x] **Step 1** — `Task.parent` FK + `order` field + `clean()`/`save()` depth-1 guards + migration `0007_*`. `c2e5b9a`
- [x] **Step 2** — `Task.top_level` manager; list endpoint filters `parent__isnull=True`. `1d2b71e`
- [x] **Step 3** — `SubTaskCreateSerializer` (whitelist `title`, `order`); routing via `POST /tasks/{parent_id}/subtasks/`. `5690a76`
- [x] **Step 4** — Promote/demote behavior (`PATCH {"parent": null}` allowed; demote blocked if would create depth 2). `be1f85b`
- [x] **Step 5** — Card morph: container with progress + inline checklist when subtasks exist. Backend prefetch + compact subtasks payload. `1486f1b`
- [x] **Step 6** — Edit sidebar: subtask creation input + ↑/↓ reorder + delete. DELETE on `/tasks/<id>/` enabled and scoped to owner. `fb5b560`

Verification still owed: NATIVE TaskDetailSheet does not yet render or edit subtasks (parity follow-up). Manual click-through of inline checklist + edit-sidebar reorder. dnd-kit intentionally not added; reorder uses ↑/↓ chevrons to ship fast.

---

## Feature 4: High-Stakes Flag  ·  STATUS: SHIPPED

Commits: `fdef32d` → `263a272` on `main`.

- [x] **Step 1** — `Task.is_high_stakes` + `stakes_reason` + cap-of-3 validator in `clean()` + migration `0008_*`. `fdef32d`
- [x] **Step 2** — Capture tool call schema additions (`is_high_stakes`, `stakes_reason`) + capture pipeline pass-through + shared cap validator. `0ab778a`
- [x] **Step 3** — Card design: muted 1px red ring + `stakes_reason` tooltip on hover. `e057d12`
- [x] **Step 4** — Sort rule: pin high-stakes when no deadline OR ≤ 2 days. Backend annotation orders `_pinned` first; frontend mirrors with a top "High-stakes" bucket. `e057d12`
- [x] **Step 5** — Cap-resolution modal lists current high-stakes with Unflag buttons; auto-retries the original save after a slot opens. `263a272`

Extra: high-stakes toggle wired into both `EditTaskPanel` and `CapturePreviewCard` (per user request). `df8c085`.

Verification still owed: NATIVE TaskDetailSheet does not yet expose the toggle (parity follow-up). Manual click-through of the cap-resolution modal end-to-end.

---

## Feature 5: Projects (No Epics)  ·  STATUS: SHIPPED

Supersedes `~/.claude/plans/feature-5-epics-and-projects-ui.md`. Decision change: no `Epic` model. `Project` is the durable grouping layer, and GitHub sync should fetch PRs/issues without auto-creating projects.

Commit: `7542486`.

- [x] **Step 1** — Drop Epic scope: no `Epic` model, no `Project.epic` FK, no epic migrations, no `/epics` page.
- [x] **Step 2** — Stop GitHub polling/manual sync from auto-creating projects or tasks for first-seen PRs/issues. Keep fetching snapshots and comments.
- [x] **Step 3** — Preserve existing linked-project behavior for historical GitHub records: comment follow-up tasks may still attach to an already linked project.
- [x] **Step 4** — Backend project/task API: keep Project CRUD endpoint; add task `project_id` PATCH support for attaching a project from the drawer; add focused tests.
- [x] **Step 5** — Frontend API/types: add `createProject`; allow `updateTask(..., { project_id })`.
- [x] **Step 6** — `ProjectDrawer` create flow, opened from the Tasks header next to `+ New task`.
- [x] **Step 7** — Task detail drawer: when a task has no project, show `Create project`; creating there attaches the new project to the task.
- [ ] **Step 8** — Optional follow-up: fuller `/projects` page with list, filters, edit/archive flow.
- [ ] **Step 9** — Optional follow-up: daily/weekly briefing grouping by project, not epic.

Explicitly out: epics, Jira fields, task-level epic FK, NATIVE Project editing, `notes/` restructure tied to epics.

---

## Feature 6: LLM Reframe Layer  ·  STATUS: NOT STARTED (last; depends on real behavioural data)

Haiku-driven hourly Celery beat. Suggestion-only, never silent title swap.

- [ ] **Step 1** — Task fields: `reframed_title`, `nudge_message`, `reframed_at`, `reframed_by_model`, `reframe_dismissed`.
- [ ] **Step 2** — Celery beat job: scan stuck tasks, call Haiku, save suggestion if confidence ≥ 0.7.
- [ ] **Step 3** — Render rule: dim original title + bold reframed + Accept/Dismiss/Snooze/Defer row.
- [ ] **Step 4** — Accept rewrite copies `reframed_title` into `title` and clears reframe fields.
- [ ] **Step 5** — Dismiss sets `reframe_dismissed = True` permanently for that task.

---

## Feature 7: Auto-Done From Capture  ·  STATUS: IMPLEMENTED, UNCOMMITTED

Scope narrowed by decision: capture should recognize obvious completed-work language and save the task as done immediately instead of returning a preview for later manual completion. No audit table, undo toast stack, or background review queue for this pass.

- [x] **Step 1** — Tool call schema additions: `status`, `completion_signal`, `confidence`.
- [x] **Step 2** — `Task.completion_signal` field + migration `0009_task_completion_signal`.
- [x] **Step 3** — Capture pipeline auto-saves high-confidence completed captures (`confidence >= 0.85`) as completed tasks with `completed_at`.
- [x] **Step 4** — Conservative server fallback for obvious completed phrases like "closed...", "responded to...", "sent...", "merged..." if the model omits status fields.
- [x] **Step 5** — Frontend response/types update; completed captures skip preview and show a "Saved as done" notice while refreshing the task list.
- [x] **Step 6** — Focused tests for completed-language auto-save and future-tense preview behavior.
- [ ] **Step 7** — Optional follow-up: true undo action from the saved-done notice.
- [ ] **Step 8** — Optional follow-up: richer toast stacking rules if this becomes a frequent multi-capture workflow.

---

## Feature 8: notes/ Directory Restructure  ·  STATUS: DEFERRED

Lands after epics have accumulated real data (suggest 2–4 weeks of use). Separate PR with migration command, manifest, rollback path, optional S3 leg.

- [-] **Step 1** — `epic_prefix(user, epic)` helper in `core/notes.py`.
- [-] **Step 2** — `migrate_project_notes_to_epics` management command (dry-run + manifest + S3 flag).
- [-] **Step 3** — Rollback path with mtime guard.
- [-] **Step 4** — Validate `index_notes` and daily briefing job against new layout.

---

## Bookkeeping

- Plan files: `~/.claude/plans/can-we-inolement-this-refactored-breeze.md` (F1) · `~/.claude/plans/feature-5-epics-and-projects-ui.md` (F5).
- Each step lands as one commit. No `--no-verify`, no co-author lines (per CLAUDE.md).
- Migrations: never auto-run — show command, wait for explicit approval.
- After every UI step run `npx fallow` as sanity check (not blocking).
