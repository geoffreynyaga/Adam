# Daily Log Analysis Workflow

**The primary human-in-the-loop Claude workflow.** Claude reads the user's Obsidian daily log and saves structured analysis to Django via tool calls.

---

## Trigger

User invokes Claude Code or Claude Desktop and says "analyze today's log," "process yesterday's log," or similar. This is always user-initiated.

---

## Inputs (read in this order)

1. `media/notes/personal/daily/YYYY-MM-DD.md` — the day's Obsidian log
2. `media/profiles/user.md` — behavioural profile for context
3. `media/skills/adhd_coach.md` + `media/skills/system_evolution.md` — analysis guidance
4. `media/summaries/daily/` — last 3 days for pattern detection

---

## Expected Daily Log Format

The Obsidian daily log follows this template (user populates it throughout the day):

```markdown
# YYYY-MM-DD

## Mood & Energy
mood: 3/5
energy: 4/5

## Today's Focus
- [ ] Task 1 (context: canonical)
- [x] Task 2 (context: precision_drones)
- [ ] Task 3

## Notes
Free-form brain dump. Anything goes. Voice transcripts, random ideas,
meeting notes, or whatever's on the mind.

## People
- Called Leo (precision_drones) — no answer
- Messaged Sally about Multipass PR review
- Meeting with HHLA Sky team — positive

## Wins
- Completed KCAA memo draft
- Merged Multipass docs PR

## Blockers / Struggles
- Couldn't focus after lunch
- JIRA ticket still unclear, need more context from team
```

---

## Claude's Analysis Sequence

Process in this order. Each step uses the tool calls defined in `intelligence/tool-calls.md`.

### 1. Log mood (`log_mood`)
Extract mood and energy from the "Mood & Energy" section.

```
mood_score: [value from log]
energy_level: [value from log]
notes: [brief context if any]
```

### 2. Complete tasks (`complete_task`)
For each `[x]` item in "Today's Focus":
- Search existing tasks for a matching title
- If found: call `complete_task` with the task_id
- If not found: call `create_task` (completed: true) — some tasks are logged ad-hoc
- Set `actual_duration_minutes` to estimated value if not explicit in log

### 3. Create open tasks (`create_task`)
For each `[ ]` item that doesn't already exist as a task in Django:
- Create the task
- Infer `job_context` from context tag in log or from content
- Set priority based on urgency cues in the log

### 4. Log interactions (`log_interaction`)
For each person mentioned in "People":
- Log the interaction type and sentiment
- If "no answer" / "no response": set `type: no_response`, `effort_logged: true`
- If unknown contact: set `create_contact: true`
- Set `follow_up_date` if the log implies one

### 5. Generate daily summary (`generate_daily_summary`)
Use the full log to synthesise:
- `highlights`: wins from "Wins" section
- `mood_pattern`: arc from mood/energy + any mood references in Notes
- `key_tasks_completed`: from `[x]` items
- `key_tasks_missed`: from `[ ]` items that were planned but not done
- `blockers`: from "Blockers / Struggles"
- `suggested_priorities_tomorrow`: max 3, based on incomplete tasks + context

### 6. Create flagged items (`flag_for_review`)
For anything ambiguous:
- Task title that matches multiple existing tasks
- A person mentioned without enough context to determine interaction type
- A date reference that doesn't parse cleanly
- Anything with confidence < 0.7

---

## Outputs

**Tool calls → Django REST API:**
- Each tool call in steps 1-5 is POSTed to Django via the agent authentication token
- Results logged in `AIInteraction.actions_taken`
- Failed validations logged with error messages; retried once

**Local markdown summary:**
- Claude writes `media/summaries/daily/YYYY-MM-DD.md`
- This is the human-readable analysis (not just structured data)
- Format:

```markdown
# Daily Summary — YYYY-MM-DD

**Mood arc:** Started at 3/5, energy was good in the morning (4/5), dropped after lunch.

## What we overcame
- [completed task 1]
- [completed task 2]

## What needs attention tomorrow
1. [priority 1]
2. [priority 2]
3. [priority 3]

## People we connected with
- [person]: [brief note]

## Patterns noticed
[Any patterns visible against the last 3 days]

## Blockers to address
- [blocker 1]
```

---

## Edge Cases

| Situation | Handling |
|-----------|----------|
| Log not found | Ask user to confirm path or offer to create the log from a verbal summary |
| Duplicate task creation risk | Search existing tasks by title before `create_task`; use `flag_for_review` if ambiguous match |
| Unknown contact | `log_interaction` with `create_contact: true` |
| Backdated log (catching up on missed days) | Process each day sequentially in date order; load prior summaries accordingly |
| No log written | Prompt for verbal summary; create log file from chat, then process normally |
| Partial log (incomplete sections) | Process what's there; note missing sections in the summary |
| Task in log has no context tag | Infer from content; if still ambiguous, default to `personal` and flag for review |

---

## Frequency

This workflow runs on-demand — always user-initiated. It is not an automated Celery job.

The related Celery periodic tasks (`generate_morning_briefing`, `generate_evening_debrief`, `compute_daily_metrics`) run automatically but are separate from this workflow. See `integrations/background-jobs.md`.
