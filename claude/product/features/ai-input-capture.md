# AI Capture Input — How It Works

The text box on `/ui/tasks/` accepts unstructured natural language with `@mention` and `/project` syntax. Job context is selected via radio buttons in the UI before typing — it is never inferred from the text. This document explains the full pipeline from typed text to saved DB record.

---

## Syntax

| Symbol | Meaning | Example |
|--------|---------|---------|
| `@handle` | Collaborator(s) | `@sallymakin @jdoe` |
| `/slug` | Project | `/tender-q2` |
| _(none)_ | Job context | Set by radio buttons in the UI — never parsed from text |

Job context is **not** a text command. The user picks it from the radio buttons (Canonical / Precision Drones / Personal) before or after typing. The selected value is sent as a separate field in the POST body alongside the raw text.

---

## The Problem in Plain Terms

You type (with "Precision Drones" already selected on the radio):

```text
Remind @sallymakin and @jdoe to send the compliance report by friday /tender-q2 urgent
```

Claude needs to:

- Return `@sallymakin` and `@jdoe` as-is — Django resolves them to Contact IDs after
- Understand `friday` means `2026-04-10` and format it as `2026-04-10T23:59:00`
- Set `job_context` to `precision_drones` — taken from the radio button value in the POST body, not parsed
- Detect `/tender-q2` and return it as the project slug — Django resolves to a Project ID after
- Infer priority 2 from `urgent`
- Infer `estimated_minutes` from the task type (short reminder → 10 min)

Claude does **not** resolve IDs for anything. It returns handles and slugs. Django resolves them all after.

---

## The `/project` Trigger and Context Loading

Without a `/project` in the text, projects are not loaded at all — no point passing data Claude won't use.

When `/tender-q2` is detected, Django does two things before calling Claude:

**1. Resolve the project:**

```python
slug = "tender-q2"
project = Project.objects.filter(slug=slug, created_by=user).first()
```

**2. Load that project's open tasks as context:**

```python
if project:
    project_context = {
        "id": project.id,
        "title": project.title,
        "job_context": project.job_context,
        "open_tasks": list(
            Task.objects.filter(project=project, status="active")
            .values("title", "priority", "deadline")[:10]
        ),
    }
```

This gives Claude meaningful context: it can see what is already in the project, avoid creating duplicates, and potentially flag if the new task overlaps with something open. The task list is capped at 10 to keep the prompt small.

If the slug doesn't match any project, it is flagged in the preview as unresolved — same pattern as handles.

---

## What Claude Is Responsible For

| Input signal | Claude's task |
|---|---|
| `@handle` (one or many) | Return all as-is in `collaborators` array |
| `/slug` in text | Return the slug as-is in `project_slug` field |
| `job_context` in POST body | Echo it directly into the tool call — never override |
| `by friday`, `next week`, `25 april` | Convert to `YYYY-MM-DDTHH:MM:00` using today's date from context |
| No deadline | Omit the field |
| `urgent`, `asap`, `critical`, `today` | Set `priority` 1 or 2 |
| No urgency signal | Infer from content weight — compliance deadline > casual reminder |
| `30 mins`, `quick call`, `half a day` | Convert to `estimated_minutes` integer |
| No duration | Infer by task type: follow-up 10 min, call 30 min, review 45 min, draft 60 min |
| Multiple independent outcomes | Return one tool call per outcome |
| Ordered/dependent actions toward one outcome | Return one parent call with an ordered `subtasks` array |
| Explicit request for a new named project | Return `new_project`; confirmation creates it and attaches the hierarchy |
| Project context provided | Use open tasks list to avoid duplicating existing work |

---

## Full Pipeline — Step by Step

```text
[Browser]                        [Django /api/capture/process/]         [Claude API]
  |                                  |                                       |
  | POST {                           |                                       |
  |   raw: "...",                    |                                       |
  |   job_context: "precision_drones"|                                       |
  | }                                |                                       |
  |--------------------------------> |                                       |
  |                                  | 1. Extract /slug if present           |
  |                                  | 2. If /slug: fetch project + tasks    |
  |                                  | 3. Load today's date                  |
  |                                  | 4. Load media/skills/capture.md       |
  |                                  | 5. Build prompt + tool schema         |
  |                                  |-------------------------------------> |
  |                                  |                                       | 6. Returns tool_use block(s)
  |                                  | <-------------------------------------|
  |                                  | 7. Resolve @handles → Contact IDs     |
  |                                  | 8. Resolve /slug → Project ID         |
  |                                  | 9. DRF validation                     |
  |                                  | 10. Build preview payload             |
  | <--------------------------------|                                       |
  | 11. Show preview in browser      |                                       |
  | 12. User edits / confirms        |                                       |
  |--------------------------------> |                                       |
  |                                  | 13. Save to DB                        |
  |                                  | 14. Log diff for learning             |
```

---

## What Claude Receives

```text
[System — from media/skills/capture.md]
You parse a quick note into structured tool calls.
Return @handles and /slugs exactly as written — never resolve them.
Convert all dates to ISO format YYYY-MM-DDTHH:MM:00 using today's date.
The job_context is provided — always use it, never override it.
...

[Context]
Today: 2026-04-04
Job context: precision_drones  ← from radio button, not parsed
Project: Tender Response Q2 (precision_drones)
  Open tasks in this project:
    - Draft KCAA submission cover letter (priority 2, due 2026-04-08)
    - Review partner liability clauses (priority 3, no deadline)
    - Confirm BridgeCo site visit dates (priority 3, due 2026-04-15)

[User message]
Remind @sallymakin and @jdoe to send the compliance report by friday /tender-q2 urgent
```

---

## What Claude Returns

```json
{
  "type": "tool_use",
  "name": "create_task",
  "input": {
    "title": "Remind @sallymakin and @jdoe to send compliance report",
    "job_context": "precision_drones",
    "priority": 2,
    "deadline": "2026-04-10T23:59:00",
    "estimated_minutes": 10,
    "collaborators": ["@sallymakin", "@jdoe"],
    "project_slug": "tender-q2"
  }
}
```

Key points:

- `collaborators` — raw handles, no IDs
- `project_slug` — raw slug, no ID
- `job_context` — echoed from the POST body, not inferred
- `deadline` — resolved from "friday" using today's date
- `priority` — 2 because `urgent` was present

---

## Django Post-Resolution

After receiving Claude's output:

```python
# Resolve handles
collaborator_ids = []
for raw in tool_output.get("collaborators", []):
    contact = Contact.objects.filter(handle=raw.lstrip("@"), created_by=user).first()
    if contact:
        collaborator_ids.append(contact.id)
    else:
        unresolved_handles.append(raw)

# Resolve project slug
project_id = None
if slug := tool_output.get("project_slug"):
    project = Project.objects.filter(slug=slug.lstrip("/"), created_by=user).first()
    if project:
        project_id = project.id
    else:
        unresolved_project = slug
```

Unresolved handles or project slugs surface as warnings in the preview — the user fixes them manually before confirming.

---

## Browser Preview

Nothing is saved until the user confirms. The preview renders:

- **Left:** task card as it will look after saving
- **Right:** editable fields — title, priority, deadline, collaborators, estimated time, project

Unresolved handles show as a warning banner with a manual assignment dropdown. Confirm sends to `POST /api/capture/confirm/`.

---

## Learning Loop

Every confirmed or edited capture is logged in `AIInteraction`:

```python
AIInteraction.objects.create(
    raw_input=original_text,
    claude_output=tool_call_json,
    user_edits=diff(tool_call_json, confirmed_payload),
    outcome="edited_then_confirmed",  # or "confirmed", "discarded"
)
```

Diffs are reviewed weekly and appended to `media/skills/capture.md` as corrections. You edit the file directly — no code deploy.

---

## The Skill File: `media/skills/capture.md`

```markdown
# Capture Skill

## What You Are Doing
Parse a quick note into structured tool calls for a single-user productivity app.
The user works across: canonical (software engineer), precision_drones (CEO), personal.

## Rules
- Task titles start with a verb: Review, Submit, Call, Remind, Draft, Chase, Block
- Return @handles exactly as written in the collaborators array — no lookup, no IDs
- Return /slug exactly as written in project_slug — no lookup, no IDs
- job_context is provided in context — always echo it, never override or infer
- Convert relative dates to ISO YYYY-MM-DDTHH:MM:00 using today's date in context
- If project context is provided, check open tasks before creating — flag duplicates
- Multiple actions in one note = multiple tool calls
- Default priority: 3. Use 1-2 for: urgent, asap, critical, today, hard deadline
- Default estimated_minutes by type: follow-up 10, call 30, review 45, draft 60

## Corrections (auto-appended)
[2026-04-04] User prefers imperative titles: "Chase X for Y" not "Remind X to send Y"
```

---

## Inference Examples

| Input | Claude returns |
|---|---|
| `call @alex tomorrow re: contract` | priority 3, deadline tomorrow 23:59, estimated 30 |
| `finish drone report by end of week` | deadline friday 23:59, estimated 60 |
| `@alice @bob @carol review PR asap` | 3 collaborators, priority 2, estimated 45 |
| `block 2 hours thursday for deep work` | estimated 120, deadline thursday, no collaborators |
| `/myproject — chase overdue invoice` | project_slug: "myproject", project tasks loaded as context |
| No `/slug` in text | project_slug omitted, no project context loaded |

---

## What to Build (Implementation Order)

1. Add `slug` field to `Project` model (auto-generated from title, unique per user)
2. `media/skills/capture.md` — write initial skill file
3. `intelligence/tools.py` — `create_task` schema with `collaborators: array[string]`, `project_slug: string`
4. `capture/api/views.py` — `ProcessCaptureView`: extract `/slug`, load project + tasks if present, call Claude, resolve handles + slug, validate, return preview
5. `capture/api/views.py` — `ConfirmCaptureView`: save, log `AIInteraction` diff
6. `intelligence/models.py` — `AIInteraction` model
7. Browser — `CapturePreview` component: rendered card + editable fields + unresolved warnings
8. Browser — wire `CaptureInput` submit to `POST /api/capture/process/`
9. Weekly script — summarise diffs, append to `capture.md`
