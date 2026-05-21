# Tool Call JSON Schemas

All tool definitions for `intelligence/tools.py`. These are passed directly to the LLM as `tools` in the API call. Each tool maps to a DRF serialiser + service function in Django.

**Confidence rule (applies to all tools):** If confidence < 0.7, call `flag_for_review` before (or instead of) the primary tool.

**Retry rule:** Max 1 retry on validation failure. If second attempt fails, stop and call `flag_for_review`.

---

## Capture & Tasks

### `create_task`

```json
{
  "name": "create_task",
  "description": "Create a new task. Use when the user mentions something they need to do, a deadline, or an action item.",
  "input_schema": {
    "type": "object",
    "properties": {
      "title": {
        "type": "string",
        "description": "Clear, actionable task title"
      },
      "priority": {
        "type": "integer",
        "minimum": 1,
        "maximum": 5,
        "description": "1 = highest, 5 = lowest. Default 3. Drives villain_level: 1-2 boss, 3 elite, 4-5 minion."
      },
      "job_context": {
        "type": "string",
        "enum": ["canonical", "precision_drones", "personal"],
        "description": "Which life context this belongs to. Required — infer from content if not stated."
      },
      "collaborators": {
        "type": "array",
        "items": { "type": "string" },
        "description": "People involved in the task. Use @handles when known. If anyone is mentioned in note/title, include collaborators. If @handle appears in title, include it here as well."
      },
      "deadline": {
        "type": "string",
        "description": "ISO 8601 date string (YYYY-MM-DD). Optional."
      },
      "tags": {
        "type": "array",
        "items": { "type": "string" },
        "description": "Topic tags: meeting, PR, reminder, email, issue, family, response, etc."
      },
      "is_boss_of_day": {
        "type": "boolean",
        "description": "Set true only when the user explicitly designates this as today's main fight. Default: false. Max one boss per user at a time; setting true clears the previous boss."
      },
      "estimated_minutes": {
        "type": "integer",
        "minimum": 1,
        "maximum": 120,
        "description": "Suggested time to complete in minutes. Always populate 1-120 — no task should exceed 2 hours. If the task feels larger, split it before saving."
      },
      "needs_confirmation": {
        "type": "boolean",
        "description": "Set true if deadline is in the past or something is ambiguous. Triggers human review."
      }
    },
    "required": ["title", "priority", "job_context"]
  }
}
```

**Edge case:** If `deadline` is in the past, set `needs_confirmation: true`.

---

### `update_task`

```json
{
  "name": "update_task",
  "description": "Update fields on an existing task.",
  "input_schema": {
    "type": "object",
    "properties": {
      "task_id": { "type": "string", "description": "UUID of the task to update" },
      "title": { "type": "string" },
      "priority": { "type": "integer", "minimum": 1, "maximum": 5 },
      "job_context": { "type": "string", "enum": ["canonical", "precision_drones", "personal"] },
      "deadline": { "type": "string" },
      "tags": { "type": "array", "items": { "type": "string" } },
      "is_boss_of_day": { "type": "boolean" },
      "estimated_minutes": { "type": "integer", "minimum": 1, "maximum": 120 }
    },
    "required": ["task_id"]
  }
}
```

---

### `complete_task`

```json
{
  "name": "complete_task",
  "description": "Mark a task as completed. Use when the user indicates they finished something.",
  "input_schema": {
    "type": "object",
    "properties": {
      "task_id": { "type": "string", "description": "UUID of the completed task" },
      "actual_duration_minutes": {
        "type": "integer",
        "description": "How long it actually took. Used for task estimation accuracy metric."
      },
      "notes": { "type": "string", "description": "Optional completion notes." }
    },
    "required": ["task_id", "actual_duration_minutes"]
  }
}
```

---

### `snooze_task`

```json
{
  "name": "snooze_task",
  "description": "Snooze a task until a specific date/time. Does not complete it — just removes it from the active view until then.",
  "input_schema": {
    "type": "object",
    "properties": {
      "task_id": { "type": "string" },
      "snooze_until": {
        "type": "string",
        "description": "ISO 8601 datetime (YYYY-MM-DDTHH:MM:SS). When the task should resurface."
      },
      "reason": { "type": "string", "description": "Optional. Why snoozed — logged for pattern analysis." }
    },
    "required": ["task_id", "snooze_until"]
  }
}
```

---

## People & Relationships

### `log_interaction`

```json
{
  "name": "log_interaction",
  "description": "Log a contact interaction: meeting, call, message, email, or a no-response attempt. Always log effort even if the other person didn't respond.",
  "input_schema": {
    "type": "object",
    "properties": {
      "contact_id": {
        "type": "string",
        "description": "UUID of existing contact. Use if the contact already exists in the system."
      },
      "contact_name": {
        "type": "string",
        "description": "Required if contact_id is not provided."
      },
      "type": {
        "type": "string",
        "enum": ["meeting", "call", "message", "email", "no_response"],
        "description": "no_response = you tried but they didn't answer/reply."
      },
      "sentiment": {
        "type": "string",
        "enum": ["positive", "neutral", "negative"]
      },
      "notes": {
        "type": "string",
        "description": "Brief notes on what was discussed or attempted."
      },
      "effort_logged": {
        "type": "boolean",
        "description": "Set true when you made an outreach attempt but received no response. This logs effort for the relationship health metric."
      },
      "follow_up_date": {
        "type": "string",
        "description": "ISO date to schedule a follow-up. Optional."
      },
      "create_contact": {
        "type": "boolean",
        "description": "Set true if contact_name is unknown in the system and should be created."
      }
    },
    "required": ["type", "sentiment", "notes"]
  }
}
```

**Edge case:** If `contact_name` is provided but not found in the DB, also set `create_contact: true`.

---

## Mood & Focus

### `log_mood`

```json
{
  "name": "log_mood",
  "description": "Log a mood and energy check-in. Call this whenever the user states or implies their current mood or energy level.",
  "input_schema": {
    "type": "object",
    "properties": {
      "mood_score": {
        "type": "integer",
        "minimum": 1,
        "maximum": 5,
        "description": "1 = very low, 5 = excellent"
      },
      "energy_level": {
        "type": "integer",
        "minimum": 1,
        "maximum": 5,
        "description": "1 = exhausted, 5 = high energy"
      },
      "notes": { "type": "string", "description": "Optional context about the mood state." },
      "location_context": {
        "type": "string",
        "enum": ["home", "work", "other"],
        "description": "Optional. Used for mood/location correlation."
      }
    },
    "required": ["mood_score", "energy_level"]
  }
}
```

---

### `start_focus_session`

```json
{
  "name": "start_focus_session",
  "description": "Start a focus timer session for a specific task.",
  "input_schema": {
    "type": "object",
    "properties": {
      "task_id": { "type": "string", "description": "The task being worked on." },
      "planned_duration_minutes": {
        "type": "integer",
        "description": "Planned session length. Typical: 25 or 45."
      }
    },
    "required": ["task_id", "planned_duration_minutes"]
  }
}
```

---

### `end_focus_session`

```json
{
  "name": "end_focus_session",
  "description": "End an active focus session and record the outcome.",
  "input_schema": {
    "type": "object",
    "properties": {
      "session_id": { "type": "string" },
      "completed": {
        "type": "boolean",
        "description": "true if the full planned duration was completed."
      },
      "notes": { "type": "string", "description": "Optional session notes." },
      "distractions": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "type": { "type": "string", "enum": ["youtube", "phone", "social_media", "procrastination", "other"] },
            "count": { "type": "integer" }
          }
        },
        "description": "Distraction types and counts logged during the session."
      }
    },
    "required": ["session_id", "completed"]
  }
}
```

---

### `log_distraction`

```json
{
  "name": "log_distraction",
  "description": "Log a single distraction event during an active focus session.",
  "input_schema": {
    "type": "object",
    "properties": {
      "session_id": { "type": "string" },
      "type": {
        "type": "string",
        "enum": ["youtube", "phone", "social_media", "procrastination", "other"]
      }
    },
    "required": ["session_id", "type"]
  }
}
```

---

## Drafts

### `draft_message`

```json
{
  "name": "draft_message",
  "description": "Draft a message for user review. NEVER sends automatically — always returns the draft text for the user to review, edit, and send manually.",
  "input_schema": {
    "type": "object",
    "properties": {
      "platform": {
        "type": "string",
        "enum": ["mattermost", "email", "sms", "partnership_memo"],
        "description": "Where this message will be sent."
      },
      "recipient_name": { "type": "string" },
      "subject": {
        "type": "string",
        "description": "Required for email and partnership_memo."
      },
      "context": {
        "type": "string",
        "description": "What this message is about. Include relevant background."
      },
      "tone": {
        "type": "string",
        "enum": ["direct", "diplomatic", "technical", "casual"],
        "description": "Default: direct."
      }
    },
    "required": ["platform", "recipient_name", "context"]
  }
}
```

> **INVARIANT:** `draft_message` **never sends.** It always returns the draft text for the user to review and send manually. This is enforced at the application layer and must be respected in all skill files.

---

## Notes

### `create_note`

```json
{
  "name": "create_note",
  "description": "Create a new note in the system.",
  "input_schema": {
    "type": "object",
    "properties": {
      "title": { "type": "string" },
      "content": { "type": "string", "description": "Markdown content." },
      "tags": { "type": "array", "items": { "type": "string" } },
      "job_context": {
        "type": "string",
        "enum": ["canonical", "precision_drones", "personal"]
      },
      "linked_task_id": { "type": "string", "description": "Optional UUID of a related task." },
      "source": {
        "type": "string",
        "enum": ["manual", "obsidian", "ai_generated", "meeting"],
        "description": "Default: manual."
      }
    },
    "required": ["title", "content", "tags", "job_context"]
  }
}
```

---

### `update_note`

```json
{
  "name": "update_note",
  "description": "Update the content or tags of an existing note.",
  "input_schema": {
    "type": "object",
    "properties": {
      "note_id": { "type": "string" },
      "content": { "type": "string", "description": "Updated markdown content." },
      "tags": { "type": "array", "items": { "type": "string" } }
    },
    "required": ["note_id", "content"]
  }
}
```

---

## Analysis

### `generate_daily_summary`

```json
{
  "name": "generate_daily_summary",
  "description": "Save a structured daily analysis summary to Django after processing a day's Obsidian log.",
  "input_schema": {
    "type": "object",
    "properties": {
      "date": { "type": "string", "description": "ISO date (YYYY-MM-DD)." },
      "highlights": {
        "type": "array",
        "items": { "type": "string" },
        "description": "Key wins and notable events."
      },
      "mood_pattern": {
        "type": "string",
        "description": "Narrative description of mood/energy arc for the day."
      },
      "key_tasks_completed": {
        "type": "array",
        "items": { "type": "string" }
      },
      "key_tasks_missed": {
        "type": "array",
        "items": { "type": "string" }
      },
      "blockers": {
        "type": "array",
        "items": { "type": "string" },
        "description": "What got in the way."
      },
      "suggested_priorities_tomorrow": {
        "type": "array",
        "items": { "type": "string" },
        "description": "Max 3 items."
      }
    },
    "required": ["date", "highlights", "mood_pattern", "key_tasks_completed", "suggested_priorities_tomorrow"]
  }
}
```

---

### `flag_for_review`

```json
{
  "name": "flag_for_review",
  "description": "Flag an ambiguous action for human review before executing. Use when confidence < 0.7, when a deadline is in the past, when a contact is unknown, or when something doesn't match expected patterns.",
  "input_schema": {
    "type": "object",
    "properties": {
      "action_type": {
        "type": "string",
        "description": "What tool/action was being attempted (e.g. 'create_task', 'log_interaction')."
      },
      "description": {
        "type": "string",
        "description": "Plain-language description of what was ambiguous or uncertain."
      },
      "reason": {
        "type": "string",
        "description": "Why this needs human review."
      },
      "suggested_fix": {
        "type": "string",
        "description": "Optional. What you think the right action is."
      }
    },
    "required": ["action_type", "description", "reason"]
  }
}
```

---

## Tool Summary

| Tool | Purpose |
|------|---------|
| `create_task` | New task from any input |
| `update_task` | Edit existing task fields |
| `complete_task` | Mark task done, log actual duration |
| `snooze_task` | Defer task without completing |
| `log_interaction` | Record any contact interaction or attempt |
| `log_mood` | Save mood/energy check-in |
| `start_focus_session` | Begin a timed work session |
| `end_focus_session` | Close session with outcome |
| `log_distraction` | Record distraction during session |
| `draft_message` | Generate draft for user review (never sends) |
| `create_note` | Save a new note |
| `update_note` | Edit existing note |
| `generate_daily_summary` | Save structured daily analysis |
| `flag_for_review` | Human review gate for ambiguous actions |

Total: **14 tools** (start/end focus session + log_distraction cover the focus flow).

All tools map to: JSON schema validation (LLM layer) → DRF serialiser (Django layer) → service function → logged in `AIInteraction.actions_taken`.
