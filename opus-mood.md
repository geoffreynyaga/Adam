# Mood, Focus, and Reports - Implementation Plan

This is the build plan for wiring mood signals and focus sessions to the backend, integrating them with finance and calendar, enriching the Opus daily/weekly briefings, and adding a Reports page. Sonnet will execute slice by slice.

## Conventions used in this file

- `[ ]` checkbox for every concrete task. Tick as Sonnet finishes each one.
- `[Sonnet]` task is mechanical / well-specced. Sonnet can do it without escalation.
- `[Opus]` task involves prose, ADHD-research framing, or skill-file authorship. Escalate to Opus to save Sonnet's time and to keep voice consistent.
- `[Sonnet, Opus review]` Sonnet writes, Opus reviews before merging.
- Pseudocode only. No real code blocks. Sonnet fills in actual code at execution time.
- All model changes must end with: "ask user before running `python manage.py makemigrations <app>`". Never auto-run.

## Guardrails (from CLAUDE.md, enforce at every slice)

The agent executing this plan MUST follow these rules. They are not negotiable and should not be relitigated mid-slice.

- **No em-dashes, no en-dashes, no emojis, no niceties.** Anywhere. Code, comments, commits, prose, file names. Use a hyphen or restructure the sentence.
- **No AI attribution in commits.** No `Co-Authored-By`, no `Generated with Claude`, no model footer. Commit messages are written as if a human wrote them.
- **No real names in dummy data, tests, fixtures, or examples.** Banned: Canonical, Precision Drones Kenya, HHLA Sky, Good Drone Co, KCAA, Multipass, Geoff Nyaga. Use generics: Acme Tech, Skyline Ops, BridgeCo, Summit Partners. Job contexts as "Job A", "Job B", "Personal" in any new copy.
- **Task title format.** Any code that creates `Task` rows or surfaces task titles in new UI must use imperative verb-first format. "Review auth middleware PR", not "Reviewing the PR" or "Q2 budget forecast submission".
- **`pnpm` only for the UI.** If a slice adds a UI dependency, use `pnpm add`, never `npm install` or `yarn add`. Show the command first, ask before running.
- **Migration commands.** Never run `makemigrations` or `migrate`. State the exact command and wait for user approval. After model changes in a slice, the slice cannot be marked complete until the user has approved and run the migration manually.
- **No destructive shell commands.** No `rm -rf`, no `DROP`, no `flush`, no `reset --hard`, no `db drop`. If a backfill or cleanup needs one, show it and wait for approval.
- **No git push without explicit instruction.** Commits are local until the user says push.
- **No auto-commit.** See commit cadence below.
- **Push back when uncertain.** The user explicitly wants to be challenged. Do not silently agree to a request that contradicts the locked decisions or the architecture. Surface the conflict, propose alternatives, wait.
- **Readable over fancy.** No clever metaprogramming, no opaque abstractions, no premature DRY. Three similar lines beats a generic helper.
- **Docstrings explain WHY, not WHAT.** Cite the locked decision number. Skip docstrings on obvious code. Never write multi-paragraph docstrings.

## Commit cadence

Per-slice loop, strictly:

1. Sonnet finishes all checkboxes in the current slice.
2. Sonnet stops and posts a short message: "Slice N complete. Files changed: X, Y, Z. Manual test steps: [...]".
3. User manually tests (clicks through UI, hits API endpoints, runs the management command, whatever the slice needs).
4. User either:
   - Approves: "looks good, commit."
   - Sends back fixes: Sonnet patches, loops back to step 2.
5. On approval, Sonnet proposes a commit message (one-line subject + optional body, no AI attribution) and waits for user to confirm before running `git commit`.
6. Sonnet does NOT start the next slice automatically. User signals when to proceed.
7. One slice = one commit. Do not bundle slices. Do not split a slice across commits unless the user explicitly asks.

## Locked architectural decisions (do not relitigate)

1. ONE central `Mood` model. All other entities (Transaction, FocusSession, Meeting, Task) get nullable FKs FROM `Mood` back to themselves. Multiple moods per source object are normal. No GenericForeignKey.
2. `Mood.score` is 0-5 (existing UI). `Mood.energy` is a NEW second 0-5 axis (valence vs arousal split).
3. `finance.Transaction.mood` (the existing `MoodTag` field) is deprecated. Backfilled to `Mood` rows with `role='spend'`, then dropped in a follow-up PR.
4. `Distraction` is a real model with `at_seconds` so we can show distraction TIMING, not just counts.
5. Per-task budget for the focus timer. `planned_minutes` for a new session = `max(5, task.estimated_minutes - sum(prior_completed_sessions.elapsed_seconds)/60)`.
6. Meetings auto-create FocusSession on accept (Option 3). User can flip "I wasn't there" to mark unattended.
7. Three-tier agent topology: Sonnet at capture (3 entry points), pure-Python Celery enricher (no LLM in hot path), Opus at daily/weekly synthesis (existing tasks, enriched input).
8. Reports page is Path A: sidebar item + page that lists existing `DailyBriefing` rows expandable inline. Weekly/monthly are Phase 2.
9. Web-only this PR. Mobile mood capture is Phase 2.
10. Docstrings on every new model/field MUST explain the WHY (cite the architectural decision number above where relevant). Comments stay minimal otherwise.

---

## Slice 1 - Core data layer

Build the schema and API. No UI changes. Verifiable with curl.

- [x] [Sonnet] Create `mood/` Django app via `python manage.py startapp mood` (ask user first).
- [x] [Sonnet] Add `mood` to `INSTALLED_APPS`.
- [x] [Sonnet, Opus review] Write `mood/models.py` with the `Mood` model. Pseudocode:
  ```
  Mood:
    user FK -> AUTH_USER_MODEL
    context FK -> core.JobContext
    captured_at datetime, indexed
    score int 0-5 nullable          # valence axis, current UI
    energy int 0-5 nullable         # arousal axis, NEW
    labels ArrayField of slugs      # union vocabulary, see LABEL_CHOICES below
    note text blank
    mode 'point' | 'range' default 'point'
    range_start datetime nullable
    range_end datetime nullable
    role 'standalone' | 'pre' | 'during' | 'post' | 'spend' | 'inferred'
    source_kind 'manual_ui' | 'focus_session_ui' | 'finance_capture' |
                'meeting_post_capture' | 'agent_inferred' | 'voice'
    focus_session FK -> focus.FocusSession nullable
    transaction FK -> finance.Transaction nullable
    meeting FK -> calendar_app.Meeting nullable
    task FK -> tasks.Task nullable
    ai_interaction FK -> intelligence.AIInteraction nullable
    created_at, updated_at
    
    Meta: ordering ['-captured_at']
    
    constraint: at most one of (focus_session, transaction, meeting, task) is set
    
    LABEL_CHOICES: angry, sad, anxious, guilty, ashamed, celebratory, happy,
                   burnout, restless, lonely, overstimulated, clear, grounded,
                   appreciated, procrastinating, hyperfocused, rejected,
                   criticized, dismissed, tired, hungry
  ```
  Docstring on the model must explain: why one table not many (locked decision 1), why both score and energy (locked decision 2), why labels are a union of finance MoodTag + UI factors + ADHD research additions (RSD, hyperfocus, physical state).
- [x] [Sonnet] Add the same `LABEL_CHOICES` to a `mood/constants.py` module so other apps can import without circular imports.
- [x] [Sonnet] Tell user the migration command: `python manage.py makemigrations mood`. Wait for approval.
- [x] [Sonnet] Create `focus/` Django app via `python manage.py startapp focus`. Ask user first.
- [x] [Sonnet, Opus review] Write `focus/models.py` with `FocusSession` and `Distraction`. Pseudocode:
  ```
  FocusSession:
    user FK
    context FK -> core.JobContext
    kind 'task' | 'meeting' | 'free'
    task FK -> tasks.Task nullable
    meeting FK -> calendar_app.Meeting nullable    # unique to allow dedupe on meeting acceptance
    planned_minutes int                            # what the user committed to at start
    started_at datetime
    ended_at datetime nullable
    status 'running' | 'paused' | 'completed' | 'ended_early' | 'cancelled'
    elapsed_seconds int default 0                  # accumulated, excludes paused time
    notes text blank                               # the new optional text input
    source 'manual' | 'meeting_accept' | 'meeting_finish' | 'agent_suggested'
    created_at, updated_at
    
    Meta: ordering ['-started_at']
    constraint: kind='task' implies task_id is set; kind='meeting' implies meeting_id is set
    constraint: unique(meeting) where meeting is not null  # enforces one FocusSession per accepted meeting
  
  Distraction:
    session FK -> FocusSession
    type slug                       # slack, phone, hyperfocus_drift, hunger, slack, ...
    at_seconds int                  # offset from session.started_at, for timing analysis
    note text blank
    created_at
    
    DISTRACTION_TYPES: slack, phone, email, social_media, person, hunger,
                       fatigue, anxiety, hyperfocus_drift, environment, other
  ```
  Docstring on `FocusSession` must explain: per-task budget approach (locked decision 5), why elapsed_seconds is a stored counter and not derived (pause windows must be excluded). Docstring on `Distraction` must cite locked decision 4 and call out that timing is the analytical payload, count alone is useless.
- [x] [Sonnet] Tell user: `python manage.py makemigrations focus`. Wait.
- [x] [Sonnet] DRF serializers for `Mood`, `FocusSession`, `Distraction`. Standard ModelSerializer.
- [x] [Sonnet] DRF viewsets + URL routes:
  - `GET/POST /api/mood/` list/create
  - `GET /api/mood/timeline/?days=7` for the metrics card
  - `GET/POST /api/focus/sessions/`
  - `POST /api/focus/sessions/<id>/end/` body: status, elapsed_seconds
  - `POST /api/focus/sessions/<id>/distractions/` body: type, at_seconds, note
- [x] [Sonnet] Django admin registrations for all three models. Default list_display, list_filter on `role`, `source_kind`, `status`, `kind`.
- [x] [Sonnet] Pytest coverage: model constraints (the at-most-one source FK, the kind-implies-FK rules, the unique meeting FK). API smoke tests.

---

## Slice 2 - Mood UI wiring (no redesign)

Replace localStorage with API. Form stays identical. Add the energy row.

- [x] [Sonnet] Add `energy` axis to the existing form in `MoodCheckInCard.tsx`. Same row of 0-5 buttons as score, labelled "Energy" with a one-line hint ("Low/calm to High/wired"). Place it directly under the score row, before the mode toggle.
  - UI design: identical 6-button row as score. Different color hint (use stone instead of mood color, energy is orthogonal). Tooltip on the label: "How activated, not how good".
- [x] [Sonnet] Replace `getMoodEntries`, `saveMoodEntry`, `subscribeToMoodEntries` in `ui/src/lib/mood.ts` to call the API. Drop `DUMMY_MOOD_ENTRIES`. Drop the localStorage layer. Use React Query for caching/invalidation if it's already in the project, otherwise a simple fetch wrapper.
- [x] [Sonnet] Update `MoodCheckInCard` to send `score`, `energy`, `labels` (was `factors`), `note`, `mode`, `range_start`/`range_end` mapped from `startHour`/`endHour`. Set `role='standalone'`, `source_kind='manual_ui'` on the POST.
- [x] [Sonnet] Update `MoodPatternCard` to read from the same API. Keep visual layout identical for now (redesign happens in Slice 9).
- [x] [Sonnet] Verify by hand: log a mood, refresh the browser, mood persists. Log a mood with a time range, verify range fields saved. Run the dev server and click through the flow.
  - Verified with authenticated API create/list for one point mood and one range mood; `/ui/` returned 200 from the running dev server. Browser automation was unavailable in this session.
- [x] [Sonnet] Update `data/dummy.ts` to drop `DUMMY_MOOD_ENTRIES` (or leave for Storybook only; remove from runtime).

---

## Slice 3 - Finance migration to Mood

The existing `Transaction.mood` field becomes a `Mood` row.

- [x] [Sonnet, Opus review] Add a `create_mood` tool call schema to `intelligence/tools.py`. Inputs: `score`, `energy`, `labels[]`, `note`, `role`, `source_kind`, plus exactly one of `transaction_id` / `focus_session_id` / `meeting_id` / `task_id` (or none for standalone). Validates server-side via DRF.
- [x] [Opus] Update `media/skills/expenditure_capture.md`. Replace the "Mood inference" table section. New behaviour: if mood is detected, emit a SECOND tool call `create_mood` after the `create_transaction` call, with `role='spend'`, `transaction_id` from the just-created transaction, `labels=[<inferred>]`. Drop the `mood` field from the transaction tool call. Add a clear "Why this changed" paragraph at the top of the section pointing at locked decision 3.
- [x] [Sonnet] Modify the finance capture handler that processes the agent output to handle the second tool call (chained tool use). The transaction must be created first (so `transaction_id` exists for the mood call). If the mood call fails validation, log warning, continue (transaction still saved).
- [x] [Sonnet] Wire `post_save(Transaction)` signal to NOT do anything new. The mood comes from the chained tool call, not from a signal.
- [x] [Sonnet] Write `finance/management/commands/backfill_transaction_mood.py`. For each Transaction with a non-null `mood` value, create a Mood row with `role='spend'`, `transaction=t`, `labels=[mood]`, `score=null`, `energy=null`, `source_kind='finance_capture'`, `captured_at=transaction.occurred_at`. Idempotent. Dry-run flag.
- [x] [Sonnet] Run `python manage.py backfill_transaction_mood --dry-run` (ask user first). Show counts. If user approves, run for real.
  - Dry-run before write: `scanned=4 created=4 skipped_existing=0`. Real run: `scanned=4 created=4 skipped_existing=0`. Dry-run after write: `scanned=4 created=0 skipped_existing=4`.
- [x] [Sonnet] After backfill verified, add `Transaction.mood` to a "fields to drop next PR" comment block at the bottom of `finance/models.py`. Do not drop now. Drop in a follow-up.
- [x] [Sonnet] Update finance API serializers to include the related Mood (one-to-many: a transaction may have several moods over time, but at creation we expect zero or one with role='spend').
- [ ] [Opus] After Slice 3 lands, manually inspect 10 backfilled rows and 10 fresh agent captures to confirm parity.

---

## Slice 4 - Focus session backend wiring

Replace the entirely client-side timer with API-backed sessions.

- [ ] [Sonnet] Add a `Task.estimated_minutes` field if not already present. Verify before adding. (Likely exists per the existing `TimerActive.tsx` reading it.)
- [ ] [Sonnet] Server-side helper `focus.services.compute_remaining_minutes(task)`:
  ```
  prior = sum(elapsed_seconds for sessions where task=t and status in ('completed','ended_early'))
  return max(5, task.estimated_minutes - prior // 60)
  ```
  Document in docstring why min is 5 (a 0-minute session is meaningless, never offer one).
- [ ] [Sonnet] Endpoint `GET /api/focus/sessions/remaining/?task=<id>` returns `{remaining_minutes, prior_elapsed_seconds, prior_session_count}`.
- [ ] [Sonnet] In `Focus/TimerActive.tsx`, on mount: call the remaining endpoint. Initialize the dial to `remaining_minutes`, not `task.estimated_minutes`. Show a small "you've already done Xm on this task" line above the timer if `prior_elapsed_seconds > 0`.
  - UI design: small grey one-liner above the task title. Format: `You've already focused 25m on this. 35m left in the budget.` Style same as the existing context label.
- [ ] [Sonnet] Endpoint `POST /api/focus/sessions/` body: `{kind, task, planned_minutes, source}`. Returns the new session row. Marks status='running', sets started_at=now.
- [ ] [Sonnet] On Start button: POST to create, store session id in component state. On End early: POST to `/end/` with computed elapsed_seconds. On natural completion: same.
- [ ] [Sonnet] Distractions: replace the in-memory `distractions` array. On each click in `DistractionPicker`, POST to `/sessions/<id>/distractions/` with `{type, at_seconds: now - startedAt}`. Optimistic update for the count display.
- [ ] [Sonnet] Add `hyperfocus_drift` to the `DistractionPicker` choices. UI design: same pill style as other distractions, label "Got pulled into another task". Tooltip: "Different from getting distracted by Slack. You went DEEPER into something else."
- [ ] [Sonnet] Add the optional notes text input.
  - UI design: small "Add a note" link below the distractions row when collapsed. Click expands a one-line textarea (auto-grows to 3 lines max). Saves on blur via PATCH to the session. Placeholder: "Anything worth remembering about this block?"
- [ ] [Sonnet] Add a "Check in" pill at the top right of the timer area for mid-session mood capture.
  - UI design: small pill button "Mood" with a heart-pulse icon. Clicking opens the existing `MoodCheckInCard` form in a modal/sheet. The form pre-fills `focus_session=<current id>`, `role='during'`, `source_kind='focus_session_ui'`. Mood saves and modal closes, no navigation.
- [ ] [Sonnet] On `SessionComplete` screen: prompt for an end-of-session mood (one-tap: score + energy only, factors and note collapsible). Save with `role='post'`, `focus_session=<id>`. Skippable.
- [ ] [Sonnet] Write tests: timer resume math, multiple sessions on same task accumulate correctly, distraction at_seconds is computed from session.started_at not navigation time.

---

## Slice 5 - Calendar integration and accept button bug

- [ ] [Sonnet] Fix the "Add notes" sidebar in `/ui/calendar/`. Two buttons side-by-side at the bottom:
  - "Accept" - accepts the meeting without requiring notes.
  - "Save notes and accept" - saves the note text AND accepts.
  - UI design: both `Button size="sm"`. Left button `variant="ghost"`, right button `variant="primary"`. Equal width. Disabled state for "Save notes and accept" only when the textarea is empty.
- [ ] [Sonnet] On either accept action, server-side: create or update the FocusSession row.
  - `kind='meeting'`, `meeting=m`, `planned_minutes=meeting.duration_minutes`.
  - If meeting end time is in the past: `status='completed'`, `elapsed_seconds=duration*60`.
  - If end time is in the future: `status='running'` (a Celery beat or signal flips it to completed once end time passes).
  - `source='meeting_accept'`.
  - Use unique constraint on `meeting` to dedupe; an UPSERT pattern (get_or_create + update) handles edits.
- [ ] [Sonnet] Add an "I wasn't there" link on the meeting card in the calendar sidebar. Visible only when the linked FocusSession exists and status is 'completed'.
  - UI design: tiny stone-400 text link "I wasn't there", inline with the meeting time. Click flips session.status to 'cancelled', elapsed_seconds to 0. Replace the link with "Marked unattended · Undo". 4-second undo window.
- [ ] [Sonnet] On a meeting time edit, server-side: re-derive the FocusSession's `planned_minutes` and `elapsed_seconds` (if completed). Don't touch user-set status='cancelled'.
- [ ] [Sonnet] On meeting deletion or unaccept: delete the linked FocusSession. Cascades cleanly.
- [ ] [Sonnet] Post-meeting one-tap mood prompt.
  - UI design: a small slide-up card from the bottom of the calendar sidebar after the user clicks Accept (either button). Title: "How did that meeting feel?" Two horizontal pill rows: score 0-5, energy 0-5. Tap one of each, auto-saves and dismisses. "Skip" link in top-right.
  - Saves a Mood with `role='post'`, `meeting=m`, `source_kind='meeting_post_capture'`.
  - This prompt only appears when the meeting end time is in the past (do not prompt for upcoming meetings).
- [ ] [Sonnet] Celery beat job `focus.tasks.complete_meeting_sessions` runs every 5 minutes. Finds running meeting-kind sessions whose meeting.end_at < now, flips to completed, sets elapsed_seconds.
- [ ] [Sonnet] Tests: dedupe on meeting accept, edit, unaccept. The "I wasn't there" toggle. Beat job math.

---

## Slice 6 - Celery enricher (no LLM)

Pure Python. Deterministic. Runs on every Mood save.

- [ ] [Sonnet] `mood/signals.py` - `post_save(Mood)` enqueues `mood.tasks.enrich_mood.delay(mood.pk)`. Skip when Mood was created BY the enricher itself (use `update_fields` or a flag on save).
- [ ] [Sonnet, Opus review] `mood/tasks/enrich.py` - implement `enrich_mood(pk)`:
  ```
  m = Mood.objects.get(pk=pk)
  
  # 1. Attach focus session if one is running
  if m.focus_session_id is None and m.role in ('standalone', 'during'):
      running = FocusSession.objects.filter(
          user=m.user,
          status='running',
          started_at__lte=m.captured_at,
      ).order_by('-started_at').first()
      if running and running.meeting_id is None:  # don't re-attach to a meeting
          m.focus_session = running
          m.role = 'during' if m.role == 'standalone' else m.role
          m.save(update_fields=['focus_session', 'role'])
  
  # 2. Attach transaction candidate if one was created in last 5 minutes
  # (do not auto-bind; flag for manual review)
  # ... write to a 'mood_review' queue if ambiguous
  
  # 3. Append to media/notes/mood/<YYYY-MM-DD>.md
  # one-line entry: "HH:MM · score=X energy=Y · labels=[...] · role · note"
  # this file is what Opus reads tomorrow morning
  
  # 4. Soft notification check
  # if 3+ moods with score <= 2 in the last 60 minutes, fire a notification
  # ("Things have been heavy this hour. Want to step away for 10?")
  # use the existing notifications.py system; do NOT create a new pipeline
  ```
  Docstring must explain: why no LLM here (locked decision 7, hot-path cost), what happens if the user logs 50 moods in a row (idempotent, debounced), and the soft notification rationale (early intervention).
- [ ] [Sonnet] Tests: mood logged during running session gets attached, mood with explicit source FK is left alone, file append is correct format, notification fires on threshold.
- [ ] [Sonnet] `media/notes/mood/` directory created if missing on first append.

---

## Slice 7 - Sonnet capture entry points

New skill files, new Sonnet wiring for free-text mood/focus input.

- [ ] [Opus] Write `media/skills/mood_capture.md`. Owns the `LABEL_CHOICES` vocabulary. Explains: when to set score vs energy, how to map RSD-flavored language to `rejected/criticized/dismissed/appreciated`, when to use `procrastinating` vs `restless`, when to use `hyperfocused`, when to leave score null (factual statement with no felt sense). Confidence threshold same as other skills (< 0.7 → flag_for_review).
- [ ] [Opus] Write `media/skills/focus_review.md`. Sonnet's parser for the focus-session text input AND the post-meeting free-text. Distinguishes:
  - A distraction event ("got pulled into Slack at 11:30") → emit `create_distraction` with `at_seconds` computed from session.started_at if a session is implied.
  - A mood signal ("got irritated when manager pinged") → emit `create_mood` with `role='during'`, `focus_session=<implied>`.
  - A neutral note ("realized I need to refactor the auth middleware before this") → emit `update_session_notes` to append to FocusSession.notes.
  - Multiple at once: emit multiple tool calls in order.
- [ ] [Sonnet] Add new tool calls to `intelligence/tools.py`: `create_distraction`, `update_session_notes`. Validate server-side.
- [ ] [Sonnet] Wire the focus-session text input (Slice 4) to optionally route through Sonnet on submit, OR save raw to notes.
  - UI design decision: TWO save modes. Default save = raw to notes (no LLM cost). A small wand icon next to the textarea triggers "Parse this with Sonnet" - explicit user opt-in per save. This avoids surprise LLM costs and respects the user's preference for explicit AI invocation.
- [ ] [Sonnet] Wire the post-meeting free-text path (if user wants to type a sentence instead of one-tap moods, expose a "Or describe in a sentence" link below the pill rows). Routes through Sonnet → tool calls.
- [ ] [Sonnet] Tests: a multi-event sentence ("got distracted by Slack at 12 and felt anxious about the deploy") produces 2 tool calls, both attached to the right session.

---

## Slice 8 - Opus daily/weekly enrichment

Existing Opus tasks. New input blocks. New output field.

- [ ] [Opus] Update `media/skills/daily_briefing.md`. New input blocks documented at the top of the skill:
  - `moods[]` - every Mood for the day with score, energy, labels, role, source.
  - `focus_sessions[]` - sessions with task/meeting linkage, planned vs actual minutes, completion status.
  - `distraction_timeline[]` - per session: list of (type, at_seconds).
  - `meetings_attended[]` - completed meeting-kind sessions with post-meeting mood if present.
  - `time_estimation_accuracy` - for completed task-kind sessions today: `actual / estimated` ratio per task.
  New output field: `mood_summary` (string, 1-2 sentences). This is what the redesigned metrics card displays. Examples in the skill file.
  Add a "Voice rules" section: never moralize about a low-mood day. Specific observation, not interpretation. No "you should". Cite RSD and shame-language invariant from the existing project rules.
- [ ] [Opus] Update `media/skills/weekly_performance_analysis.md` with the same input blocks and a `mood_week_summary` output (1 paragraph). Add: week-over-week mood/energy delta, top distraction patterns, time-estimation drift trend.
- [ ] [Opus] Update `media/skills/adhd_coach.md`. Add an "Emotional context awareness" section explaining how to read recent mood + energy + distraction patterns when responding. Reference `claude/research/adhd-foundations.md` for the WHY.
- [ ] [Sonnet] Modify `intelligence/tasks/briefing.py` (or the daily briefing task wherever it lives) to load the new blocks before the Opus call. Pass them in the structured input.
- [ ] [Sonnet] Modify `intelligence/models.py::DailyBriefing` to add `mood_summary` field (TextField, blank). Ask user: `python manage.py makemigrations intelligence`.
- [ ] [Sonnet] Modify `intelligence/tasks/performance.py::generate_weekly_performance_analysis` similarly. The weekly output appends to `progress.md` (existing behaviour, do not refactor per user direction). Add the `mood_week_summary` block as a new section in the appended markdown.
- [ ] [Opus] After Slice 8 lands, manually trigger the daily briefing for a recent day with mood data and read the output. Iterate on the skill file if the voice is off.

---

## Slice 9 - Metrics card redesign

`MoodPatternCard.tsx` rewrite. Same file, new layout.

- [ ] [Sonnet] Replace the body of `MoodPatternCard.tsx` with the three-section layout:
  - Top: title + 7-day avg badges (M and E).
  - Middle: dual line chart. SVG, no chart library if a simple one isn't already in the project. Mood line is solid with a valence color gradient (red → amber → grey → teal → green). Energy line is dashed, lighter stone color. Same x-axis. Tiny y-axis labels (0-5).
  - Section: "By source" - horizontal stat row: `focus 3.8 · meetings 2.1 · spend 1.9 · ad-hoc 3.5` (averages).
  - Section: "Top labels" - pill list of top 3 labels by frequency over 7 days, with counts.
  - Bottom: callout box with `mood_summary` from the latest `DailyBriefing`. Style as a light stone-50 box with a small "Yesterday's read" label.
  - UI design: keep the card body padded `p-5` like before. Sections separated by `mt-5`. The chart fills the card width, height around 80px. The callout is the visual anchor.
- [ ] [Sonnet] Add API endpoint `GET /api/mood/aggregates/?days=7` returning `{daily_mood[], daily_energy[], by_source[], top_labels[]}` so the card doesn't compute on the client.
- [ ] [Sonnet] Add API endpoint `GET /api/intelligence/briefings/latest/` returning the latest DailyBriefing for the user, including `mood_summary`. (May already exist for War Room - check first.)
- [ ] [Sonnet] Visual QA: log enough varied mood data to populate the card. Inspect at multiple widths (the metrics page is desktop-first but should not break narrow).

---

## Slice 10 - Reports page

Sidebar item + page. DailyBriefing only. Stubs for weekly/monthly.

- [ ] [Sonnet] Add a `Reports` nav entry in `ui/src/components/layout/Sidebar.tsx`.
  - `to: '/ui/reports/'`
  - Icon: a simple document-with-lines SVG (16x16, same stroke style as existing icons).
  - Position: between Calendar and Suggestions in the nav array.
- [ ] [Sonnet] Create `ui/src/pages/Reports/index.tsx`. Layout:
  - PageWrapper title "Reports", subtitle "Daily reads and longer arcs."
  - Top: two ghost stub cards side-by-side, "Weekly" and "Monthly", with text "Coming soon. Generators land in Phase 2." Light stone-50 background, dashed border. Visually present so the user remembers the shape.
  - Below: section "Daily" with a list of expandable cards, one per `DailyBriefing` row, newest first. Card collapsed shows: date (formatted "Mon, 28 Apr"), status pill (normal/heavy/critical with appropriate stone colors, NOT red/green per the no-colored-borders rule), summary one-liner truncated. Click expands inline: full summary, mood_summary block (if present, render with a small "Mood" label above), no navigation.
  - UI design: cards stacked vertically, `border border-stone-200 rounded-xl bg-white`. Expanded state adds a top border-stone-100 separator before the body.
  - Pagination: simple "Load more" button at the bottom, page size 14 (two weeks).
- [ ] [Sonnet] Add API endpoint `GET /api/intelligence/briefings/?page=1&page_size=14` (paginated). Use DRF default pagination.
- [ ] [Sonnet] Wire the route in `ui/src/router.tsx` (or equivalent).
- [ ] [Sonnet] Visual QA: confirm sidebar entry appears, page loads, briefings expand inline.

---

## Slice 11 - Research doc and skill polish

The WHY layer.

- [ ] [Opus] Write `claude/research/adhd-foundations.md`. Sections:
  - **Decision-anchored research.** Each architectural decision in this PR (locked decisions 1-10) gets a paragraph citing the underlying ADHD literature. Specifically: dual-axis mood (valence/arousal split), RSD as a load-bearing label, hyperfocus drift as a distinct distraction class, time-blindness telemetry rationale, the case against periodic standardized check-ins for self-tracking, the case against wearable integration this phase.
  - **What we deliberately did NOT build.** PHQ-9/GAD-7 periodic check-ins, biometric/HRV integration, medication window tracking, per-task interest score, body-doubling tagging, post-spend follow-up mood prompts. One paragraph per item explaining the tradeoff.
  - **Research-aware future work.** Phase 2 candidates ranked by evidence weight.
  - **Citation discipline.** When we say "research shows", we name the specific source (Dodson on RSD, Brown's executive function model, etc.). No vague appeals to "studies".
  Voice: dry, opinionated, terse. This is for future-Claude to read, not for the user. Length target: ~600-1000 words.
- [ ] [Opus] Update `media/skills/performance_mapping.md`. Add a short section "Mood-aware mapping" explaining that when the completed task has linked moods (via FocusSession), the prompt may use them as evidence weight (anxious-during-completion is different from clear-during-completion). Do NOT change the JSON output format.
- [ ] [Sonnet] If `MEMORY.md` index needs new entries for the user's auto-memory, do not modify it directly. Surface a suggestion in chat for the user to approve.

---

## Phase 2 (out of scope this PR - listed so we do not lose them)

- [ ] Multi-row timeline page at `/ui/metrics/mood-timeline/`. Focus sessions, moods, transactions, meetings on one horizontal axis. Hover for detail.
- [ ] WeeklyReport and MonthlyReport models + generators + skill files. Reports page surfaces all three tiers.
- [ ] Mobile (Expo) mood capture screen. Thin client over the same API.
- [ ] Drop the deprecated `Transaction.mood` field after one stable release.
- [ ] Post-spend follow-up mood prompt (anticipated vs actual mood gap detection).
- [ ] Per-task `interest` score for interest-driven engagement modeling.
- [ ] Promote `progress.md` log entries and weekly analyses to DB rows IF Reports needs them. (User has explicitly said no for now: continue reading via the existing notes UI.)
- [ ] Biometric integration (HRV, sleep). Skip until there is a hardware story.

---

## Token-optimization note for the user

When invoking Sonnet to execute this plan:

- Hand it ONE slice at a time. Do not paste the whole file.
- For `[Opus]` tasks, switch the active model to Opus before starting that task. Sonnet writing skill files or research docs is a tax (voice will drift; ADHD-specific framing will get watered down).
- `[Opus review]` means Sonnet writes the code, you (or the user) flips to Opus for a single-pass review of the diff. Cheaper than Opus writing from scratch.
- The slice ordering matters. Slice 1 must land before any UI work. Slice 6 (enricher) must land before Slice 7 (Sonnet entry points) so the FK auto-attachment works on day one.
- After every slice, ask the user to manually verify before starting the next. Sonnet has no way to know if the UX feels right.
