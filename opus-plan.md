# Opus Plan: Calendar feature in `NATIVE/src/app/(tabs)/calendar.tsx`

Source spec: `media/notes/geoffreynyagak@gmail.com/Personal/ADAM/calendar/Calendar.md`.
This plan turns the raw spec into something Sonnet can build, with the parts I think
are wrong called out before any code is written.

---

## 0. What I think you actually want (sanity check, revised)

You corrected me: **Gemini summarisation does not run on our backend.** All your
meetings happen in Google Meet, where Gemini already produces a summary in
Workspace. You then paste that summary into our UI. Our backend stores the
pasted text and routes it; it does not generate it.

So the revised flow:

1. Mobile reads today's events from the iPhone's native calendar via
   `expo-calendar` (read-only -- see 0A).
2. You tap an event, paste the Gemini-produced summary into a sheet.
3. The sheet asks for: context, optional project tag, 1-on-1 toggle, and **the
   destination file path** (with a smart default -- see 1.2).
4. **The markdown file is the source of truth for the summary text.** The
   backend appends the pasted block to the chosen file under
   `notes/<email>/...`. The `Meeting` DB row stores only metadata, the path
   pointer (`notes_file_path`), and `notes_saved_at`. The summary prose is
   never duplicated into a database column.
5. While processing the request, the backend uses the pasted summary text
   (in-memory only) to create one `Interaction` per matched attendee
   (truncating to ~280 chars for `Interaction.summary`). After that, the text
   exists only in the file. `relationship_strength` recomputes via the
   existing signal.

Open question: does the backend also do a small structured-extraction pass on
the pasted summary to pull out action items into suggested `Task` rows, or do
you create tasks manually? See section 5, question 11.

If the above is still wrong, stop here and correct me before reading further.

---

## 0A. Hard rules (do not soften without explicit instruction)

These are non-negotiable for this feature. They override anything else in the
plan if there's ever a conflict.

1. **Never write to the device calendar.** This app is read-only against
   `expo-calendar`. Forbidden methods (don't import, don't reference):
   - `Calendar.createEventAsync`
   - `Calendar.updateEventAsync`
   - `Calendar.deleteEventAsync`
   - `Calendar.createCalendarAsync`
   - `Calendar.updateCalendarAsync`
   - `Calendar.deleteCalendarAsync`
   - `Calendar.createAttendeeAsync`
   - `Calendar.updateAttendeeAsync`
   - `Calendar.deleteAttendeeAsync`
   - `Calendar.createReminderAsync` / `updateReminderAsync` / `deleteReminderAsync`

2. **Never add or modify attendees anywhere.** The attendee list is read from
   the device calendar and used as input only. We never push it back, never
   invite anyone on the user's behalf, never add a counterparty to a meeting
   the user didn't already have on their calendar.

3. **AI-extracted action items become `Task` rows with `status='suggested'`.**
   They never become new calendar events, even if Gemini phrases them like
   "schedule a follow-up with X". A meeting being booked is a human decision.

4. **Notes flow is one-way: device → ADAM backend.** Saving notes never
   echoes back to the iOS calendar's notes field, even though `expo-calendar`
   would technically allow it.

5. **If a future feature ever needs to write to the calendar** (e.g. blocking
   focus time, accepting an invite), it must:
   - Show a preview of the exact event payload to the user.
   - Require an explicit confirm tap.
   - Be opt-in via a setting that defaults to off.
   - Be added to this rules list with the same review-before-write requirement.

6. **Permissions:** request the minimum that lets us read events. On iOS 17+
   that's the read-only auth level. If `expo-calendar` doesn't expose a
   read-only request path on the version we're on, we still call the only
   available method, but the code never exercises any write API regardless of
   the granted level.

Sonnet: if you ever feel like you "need" to call a write method, stop and ask.
Don't add a "small" exception.

---

## 1. Things in the spec I think are wrong, or at least worth a fight

These are the load-bearing decisions. I'd rather argue now than rip code out later.

### 1.1. "Mobile reads device calendar instead of ICS" -- you confirmed: rework

You said: *"we can also rework the django models since they were put there with ics
files in mind, i do not need ics files anymore if the mobile option is viable. we
can simplify things."*

Good. ICS as the import path was always going to bite us (per-device IDs that don't
match `ical_uid`, double-storage, recurrence-rule ambiguity). Dropping it lets the
schema match how the system is actually used.

**Pre-flight checks -- all answered:**

1. **expo-calendar attendees on iOS:** acceptable if iOS strips them. You'll
   add attendees manually in the notes sheet when pasting. So the meeting
   notes sheet needs an attendee picker (search `Contact`, add by name/email,
   or quick-create) that's pre-populated from device data when available and
   empty otherwise. Spike still useful for tuning the UX (do we show the
   picker collapsed when device gave us 5 names, or open by default?), but
   it's no longer a gate.

2. **Work calendar subscribed on iPhone:** confirmed. Calendar picker on
   first launch lets you select which device calendars to include; you'll
   tick the work one then.

3. **Web read-only:** confirmed, with one nuance -- the **web also gets the
   paste-notes flow**. Read-only for events (mobile populates `Meeting`,
   web doesn't create them) but writable for notes. Same endpoint
   `POST /api/calendar/meetings/<pk>/notes/`, same file write, same
   `MeetingSuggestion` extraction. So if you're at the laptop and want to
   paste from a Google Doc directly, you can.

4. **ICS removed completely:** confirmed. No conditional / fallback path.
   Delete list in the next subsection is final.

**Proposed new schema (replaces `CalendarFeed` / `CalendarImportBatch` /
`CalendarEvent` / `CalendarEventAnalysis`):**

```
Meeting
  user                   FK
  device_event_id        str       # opaque iOS event id, scoped per-device
  device_calendar_id     str       # which iOS calendar it came from
  title                  str
  starts_at              datetime
  ends_at                datetime
  starts_on_date         date      # denormalised for cheap day filters
  location               str
  organizer_email        str
  attendees_json         JSON      # [{email, name, status}, ...] read from device cal
  meeting_url            str
  recurrence_series_id   str       # sha256, see 1.2 -- empty for one-off events

  job_context            FK JobContext (nullable)
  project                FK Project (nullable)
  linked_task            FK Task (nullable)
  is_one_on_one          bool      # manual toggle, see 1.2
  is_cancelled           bool

  # User-supplied summary (the Gemini paste). Backend never generates this.
  summary_markdown       text
  notes_saved_at         datetime  # when you actually pasted notes; null = no notes yet
  notes_file_path        str       # storage-relative, where the markdown was appended

  # Optional structured extraction (see section 5 question 11)
  action_items_json      JSON      # [{title, description}, ...] -- only populated if we run the Haiku pass
  extraction_done_at     datetime

  counterparties         M2M Contact   # set by attendee-match pass at note save

  created_at, updated_at
  unique_together = ('user', 'device_event_id')
```

Why fold `Analysis` back in: there's no scenario where you have a `Meeting`
without potentially having notes for it, and the OneToOne adds a join with no
benefit. The per-row cost of a few empty text fields is nothing.

**What gets deleted:**

- `calendar_app/models.py`: `CalendarFeed`, `CalendarImportBatch`,
  `CalendarSourceType`, `ImportBatchStatus`, `EventContextSource`,
  `CalendarEvent`, `CalendarEventAnalysis`.
- `calendar_app/services.py`: the entire `process_ics_upload` pipeline.
- `calendar_app/api/views.py`: `FeedListView`, `FeedCreateView`,
  `FeedDetailView`, `ImportView`, `BatchListView`. Keep and rewrite the event
  views to operate on `Meeting`.
- `calendar_app/api/urls.py`: drop the feed/batch/import routes.
- `ui/src/components/calendar/IcsUploadPanel.tsx`: delete.
- `ui/src/api/calendar.api.ts`: drop `getFeeds`, `createFeed`, `updateFeed`,
  `importIcs`, `getBatches`, all the `CalendarFeed` / `ImportBatch` types.
- All ICS-related migrations get squashed when we land the rework.

**What gets migrated:** confirmed -- **wipe.** Existing `CalendarEvent`,
`CalendarFeed`, `CalendarImportBatch`, and `CalendarEventAnalysis` rows are
test data. The migration drops the tables outright. No copy, no
`legacy-ics-<old-pk>` synthesis. If you change your mind before this lands,
say so; once the migration runs, the data is gone.

**One worry I have:** if you ever switch phones or wipe the device, every device
event ID changes and the next sync looks like 100% new meetings, with the old
ones orphaned. Acceptable for v1 since you're a single user on one device, but
worth flagging. Long-term fix is a fingerprint (`hash(title + starts_at +
attendee_emails)`) as a fallback identity, but don't build that yet.

### 1.2. The note file path logic -- now powered by existing helpers + a recurring-series memory

The infrastructure is already there:

- `core/notes.py` exposes `project_prefix(user, project)` →
  `notes/<email>/<context-folder>/<project-slug>` and `write_note(path, content)`.
- `tasks/signals.py` already auto-creates
  `<context>/<project-slug>/meetings.md` on Project save with a frontmatter
  header and `<!-- Append meeting notes below. Format: ## YYYY-MM-DD Topic -->`.
  So when you tag a meeting with a project, the file is **already there**, and
  we just append a `## YYYY-MM-DD Title` block.

What's missing: 1-on-1 paths, "loose" meeting paths, and a way to remember the
file for a recurring series.

**Proposed resolution order at note-save time. ✓ The sheet shows the resolved
path with an Edit button so you can override.**

1. **If this meeting belongs to a recurring series and a previous occurrence
   has `notes_file_path` set** → propose that path (append the new occurrence
   under a `## YYYY-MM-DD` header). You almost never have to think about it.
2. **Else if you tag a Project** → `project_prefix(user, project) +
   '/meetings.md'`. Append `## YYYY-MM-DD Title` block.
3. **Else if you tick 1-on-1 AND there's exactly one matched non-self
   attendee** → `<context-folder>/People/<contact-slug>/meetings.md`. Append.
   This mirrors the existing on-disk pattern (e.g.,
   `Canonical/People/yanisa/meetings.md`,
   `Canonical/People/michaeldub/meetings.md`,
   `Personal/People/wife/meetings.md`).
4. **Else (default for one-off group meetings)** →
   `<context-folder>/meetings/<YYYY-MM-DD>--<slug-of-title>.md`. Write a new
   file each time, no append.

**New helpers in `core/notes.py` (mirror `project_prefix` exactly):**

- `contact_prefix(user, contact)` → `notes/<email>/<context-folder>/People/<contact-slug>`.
- `one_on_one_path(user, contact)` → `contact_prefix(...) + '/meetings.md'`.
- `loose_meeting_path(user, context, date, title)` → `context_prefix(...) +
  '/meetings/' + iso_date + '--' + slugify(title) + '.md'`.

**New Contact signal in `people/signals.py` (mirror `tasks/signals.py` exactly):**

When a `Contact` is saved with `created=True` and the contact has a context
with `notes_folder` set:

- Create `<context>/People/<slug>/index.md` with frontmatter (`type:
  person_index`) and a stub for bio/role/relationship-strength.
- Create `<context>/People/<slug>/meetings.md` with the same `meetings_log`
  frontmatter the project signal uses.

This is essentially a copy-paste-modify of `tasks/signals.py`. Same pattern,
same `write_note(..., overwrite=False)` semantics, same silent-skip if context
is missing `notes_folder`.

**Contact slug source:** `Contact` already has `handle` (nullable) and
`fullName`. Add a `slug` field if it doesn't exist (auto-generated:
`slugify(handle or fullName)[:50]`), unique per `(user, context)`. Looking at
your existing folders (`yanisa`, `michaeldub`, `ricardoabr`) the convention is
already first-name-ish or handle-derived; `slugify(handle or fullName)` will
produce close-enough values. Manual edit in admin if needed.

**The Edit button**: tapping it opens a small picker with the four resolved
paths and a "custom path" text input. Whatever you choose is saved on
`Meeting.notes_file_path`. For recurring series, that choice becomes the
default for every future occurrence -- which is the answer to your "how do we
know it's recurring so we save the link once" question. We don't need to know
it's recurring up front; we just remember the path the first time and reuse it.

**Project meeting frontmatter is autogenerated by `tasks/signals.py`** -- you
already have it. We don't redefine those rules; we just append.

**Hard pushback on auto-detect-1:1-by-attendee-count, still:** smart default
yes (pre-tick the toggle when there are exactly two attendees), automatic save
no. The toggle is one tap. Don't make the system guess when the button removes
all ambiguity.

**Recurring detection in practice:** `Calendar.getEventsAsync(...)` returns
each occurrence with its own `id` but iOS expands recurring events with a
`recurrenceRule` field -- when iOS hasn't stripped it. The cheapest stable
series identifier is a hash:
`sha256(title + organizer_email + sorted(attendee_emails) + recurrence_rule_str)`.
Store it on `Meeting.recurrence_series_id`. Two occurrences of "Weekly
Multipass Sync" produce the same hash; one-off events produce a unique hash
and behave exactly like before.

**✓ Fallback when iOS strips the recurrence data:** at note-save time, if
`recurrence_series_id` came in empty, the server runs a fuzzy lookup before
resolving the file path:

```
Meeting.objects.filter(
    user=request.user,
    title__iexact=meeting.title,            # or normalised title
    organizer_email=meeting.organizer_email,
    starts_at__gte=now() - timedelta(days=120),
    notes_saved_at__isnull=False,
).order_by('-starts_at').first()
```

If a match is found:
- Copy its `recurrence_series_id` (or generate a fresh one and backfill the
  match) onto the new meeting -- so future occurrences also chain.
- Use its `notes_file_path`, `is_one_on_one`, `job_context`, `project` as the
  proposed defaults in the sheet (still overridable).

This means even purely-manual recurring meetings (where iOS gave you no
`recurrenceRule`) still chain together after the second occurrence, with no
extra UX.

**✓ Manual "Copy settings from..." button.** Sits in the notes sheet next to
the Edit-path button. Opens a search modal:

- Search previous meetings by title (server-side, returns the user's last
  ~20 meetings matching the query).
- Each result shows: title, date, context, project, 1-on-1 flag, file path.
- Tap one → all those fields pre-fill on the current sheet (you still have
  to confirm and tap Save).

This handles two cases the auto-fallback misses:

1. The meeting title changed slightly (e.g., "Weekly Multipass Sync" →
   "Multipass Sync"), so the auto-lookup didn't match.
2. The current meeting is conceptually related to a different one but isn't
   recurring (e.g., "Christoph 1:1 ad-hoc" should copy from the regular
   "Christoph 1:1" file).

Confirm the resolution order, or change it.

### 1.3. Separate "MeetingSuggestion" model -- you overrode my pushback, here's the design

Original pushback (kept for the record): I argued for extending `Task` with
`status='suggested'` to avoid duplicate model + sync glue. **You overruled this.**
You want a separate model with its own table in the mobile app and the web UI.

Reading your reasoning back from `Calendar.md`: suggestions are conceptually
different from tasks -- they're noisy, ephemeral, and might be auto-discarded
or re-extracted. Mixing them into the active `Task` table pollutes counts,
priority queues, and the boss/villain framing. Separate model is the right
call. Dropping my objection.

**Proposed model:**

```
MeetingSuggestion
  user                FK
  meeting             FK Meeting   on_delete=CASCADE
  title               str          # imperative verb-first per CLAUDE.md
  description         text         # the surrounding context from the summary
  source_excerpt      text         # the ~2-3 line excerpt the AI pulled this from

  status              str          # 'pending' | 'approved' | 'dismissed'
  approved_at         datetime
  dismissed_at        datetime

  resulting_task      FK Task      nullable, on_delete=SET_NULL

  created_at, updated_at

  Meta:
    indexes = [('user', 'status'), ('meeting',)]
    ordering = ['-created_at']
```

**Lifecycle:**

- AI extraction creates `status='pending'` rows.
- User taps "approve" → server creates a `Task` with `title`,
  `description=description + '\n\nFrom: ' + meeting.title`,
  `context=meeting.job_context`, `project=meeting.project`,
  `source='ai_meeting_extract'`, then sets `suggestion.resulting_task = task`,
  `status='approved'`, `approved_at=now()`.
- User taps "dismiss" → `status='dismissed'`, `dismissed_at=now()`. No task
  created. Stays in DB as a record so the same suggestion isn't re-extracted
  if the meeting is reprocessed.
- When `resulting_task.status` changes to 'completed' → a signal updates the
  suggestion's display state (e.g., a `task_status` virtual column read in the
  serializer). We don't add a separate `closed_at` on the suggestion -- the
  task's completion is the truth.

**UI surface (both platforms):**

- Mobile: a "Suggestions" section inside the meeting detail sheet (each row =
  approve/dismiss buttons), plus a global tab/screen "Pending suggestions"
  reachable from the calendar tab header (badge count for `status='pending'`).
- Web: a new `/ui/suggestions/` page with a table grouped by meeting. Each
  row has approve / dismiss / "view source" actions.

**Backend deltas (replaces the optional Haiku block in 3.2):**

- New model `MeetingSuggestion`.
- New endpoints:
  - `GET /api/meetings/suggestions/?status=pending` -- list.
  - `POST /api/meetings/suggestions/<pk>/approve/` -- creates the Task.
  - `POST /api/meetings/suggestions/<pk>/dismiss/`.
- New Celery task `extract_meeting_suggestions(meeting_id)` -- the Haiku call,
  fired after note save.
- Skill file `media/skills/meeting_suggestion_extractor.md` defining the JSON
  schema Haiku returns: `[{title, description, source_excerpt}, ...]`.
- One small `Task` change: add `source` choice `'ai_meeting_extract'` and a
  `linked_meeting` FK (so completing a task can find its suggestion).

This is more code than my original "just extend `Task`" proposal, but it gives
you the clean separation between "noise the AI saw" and "things I committed
to".

Question for you: should suggestions appear in War Room (e.g., a "Things from
yesterday's meetings to triage" card)? I'd say yes, but it's out of scope for
`calendar.tsx`. Logged as Phase 3.

### 1.4. The standup detection idea -- accept the limit

You wrote: *"only notice when someone mentions me as a point of=r if i mention
someone."* That requires speaker attribution in the transcript. You're pasting
notes by hand or pulling a meet summary; neither has reliable "who said what".

**Proposal:** standups don't auto-generate interactions. If a standup actually
mattered, you tap "+ log interaction" on the contact yourself. Don't burn LLM
budget heuristically scanning standup notes for mentions when the precision will
be bad enough that you'll mistrust every score.

Push back if you disagree, but I'd rather have a small system that works than a
big one that's wrong 30% of the time.

### 1.5. "I need to tell Claude my name and handles"

✓ Right idea, wrong place. This belongs in `media/profiles/user.md` (already exists
per CLAUDE.md). Not a calendar feature. Done: `media/profiles/user.md` has `aliases:`
block with name, GitHub handle, email variants, etc.

### 1.6. Cleanup of meetings without notes

✓ You worried about "primary key churn". Don't delete. Just filter them out of
analytics with `Q(notes_saved_at__isnull=False)`. PKs stay stable, the data
stays available if you ever want it, and the backend does no destructive work.
Done: `documented_meetings_30d` count added to briefing context snapshot.

### 1.7. Reading the linked Google Doc/Sheet -- what's actually possible

You asked: "in my situation [meeting notes are] a linked google sheet, is this
possible?"

Direct answer: **`expo-calendar` cannot read the Google Doc itself.** What it
gives you is the event's `notes` text field, which on iOS contains whatever
Google Calendar wrote into the event description -- typically the Meet URL
plus a `https://docs.google.com/...` link to the Gemini-generated notes doc.
iOS does not follow that link or fetch the doc.

Three options for getting the doc text into our system, in order of effort:

- **(1) Manual paste, what the v1 plan assumes.** You open the linked doc,
  copy the Gemini summary, paste it into our sheet. No new auth, no new
  integrations. This is what the rest of this plan describes.

- **(2) One-tap deep link.** Trivial addition: parse the first
  `https://docs.google.com/...` URL out of `event.notes`, render an "Open
  notes in Google Docs" button on the meeting detail sheet. Tap → iOS routes
  to the Google Docs app or browser. You then copy + paste back. Saves about
  two taps per meeting. ~10 lines of code, no backend.

- **(3) Server-side Google Drive API fetch.** The "real" automation. Requires:
  Google OAuth (users sign in with Google to authorise Drive read scope),
  refresh-token storage in the DB, a Drive API client to fetch
  `documents.get` or `files.export` (text/plain), error handling for "doc
  doesn't exist yet" (Gemini takes a few minutes post-meeting), and a Google
  scope review every 6 months for the verified-app status. Not impossible --
  it's a normal Google integration -- but it's its own workstream. **Out of
  scope for the calendar feature; tracked as Phase 4 if you want it.**

**My recommendation:** ship (1). Add (2) the first time you find yourself
swearing at the copy-paste flow. Build (3) only if you also start using the
desktop UI for meeting notes (where the deep link is less useful) and the
weekly time saved exceeds the cost of maintaining the OAuth integration.

Most "read meeting notes automatically" tools (Otter, Read.ai, Fellow) use
path (3) or run their own bot in the meeting. We don't need that level of
automation for a single-user tool.

### 1.8. `expo-calendar` vs Google Calendar API -- what we're actually reading

You asked: can `expo-calendar` read Google Calendar, or only native?

**Direct answer:** `expo-calendar` reads only the device's native calendar
database (EventKit on iOS, CalendarContract on Android). It does not call
Google Calendar's API.

**In practice:** when you add a Google account in iOS Settings → Mail/Accounts
and enable Calendars, iOS syncs that Google calendar into EventKit. Once
there, `expo-calendar` reads it like any other -- iCloud, Exchange, whatever.
You confirmed your work calendar is subscribed on the phone, so the events
flow through.

**The trade-off you're taking:** iOS sometimes strips fields during the
Google → EventKit sync. The well-known losses:

- Attendee email + response status (often blank for events you didn't
  organise).
- Recurrence rule details (iOS reduces complex rules to simpler
  approximations).
- Google-specific structured data (Meet link's `conferenceData`, custom
  Calendar properties).
- HTML formatting in the description (flattened to plain text).

We already accepted these via the manual attendee picker (1.1 pre-flight #1).

**The alternative -- direct Google Calendar API.** Mirrors the Google Drive
option in 1.7: needs OAuth (`expo-auth-session` + Google scope), refresh
token storage, scope review every 6 months. You'd get full Google fidelity:
proper attendees, RSVPs, structured Meet metadata, and you could read
calendars the user hasn't subscribed in iOS Settings (e.g., a side-project
calendar you don't want syncing to your phone). Worth it only if the iOS
sync layer keeps stripping fields you actually need.

**Recommendation:** stay on `expo-calendar` for v1. Reconsider Google
Calendar API only if (a) the manual attendee picker becomes a real friction
point, or (b) you start using calendars you deliberately don't sync to iOS.
Tracked as Phase 5 (after Phase 4's Drive API option) if needed.

---

## 2. Scope cut for `calendar.tsx` v1

This file gets:

- ✓ Permission prompt + "pick which device calendars to sync" screen.
- ✓ Read events from device calendar via `expo-calendar`.
  Implemented with the current default range of today → Friday, skipping weekends by default.
- ✓ Render those events (replace `CALENDAR_EVENTS` mock data in `data/mock`).
- ✓ Tap event → bottom sheet with: title, time, attendees, notes textarea, "1-on-1"
  toggle, project picker, save button.
- ✓ POST notes to a backend endpoint.
  Implemented as `POST /api/calendar/staged-events/<pk>/notes/` after staged sync.
- ✓ Show, on the event sheet, any AI-extracted suggestions or summary the backend
  has produced (poll once after save, or just say "summary will appear in War
  Room" -- decide in 4.x). Implemented: after note-save the detail sheet re-opens
  and polls for suggestions every 6s for up to 30s. Approve/dismiss inline.

This file does **not** get:

- The Gemini summarisation pipeline (backend, separate task).
- The `Interaction` creation logic (backend, fired from the same endpoint).
- The contact-matching modal for unknown attendees (Phase 2; v1 just lists them).
- The suggested-tasks scheduler (backend Celery beat, separate task).
- Any change to the web `/ui/calendar/` (out of scope; web stays ICS-driven).

---

## 3. Architecture (proposed)

### 3.1. Mobile -- use `expo-calendar` directly, don't build a wrapper

You said: use `expo-calendar` (https://docs.expo.dev/versions/latest/sdk/calendar/)
instead of custom code. Agreed. The right move is to call the SDK directly from
the screen and the sync hook. No `useDeviceCalendar` abstraction layer that just
re-exports the SDK with worse naming.

```
NATIVE/src/
  app/(tabs)/calendar.tsx              # ✓ thin route wrapper
  features/calendar/                   # ✓ extracted feature folder
    CalendarScreen.tsx                 # ✓ screen: agenda/day/week, calls expo-calendar directly
    components/
      MeetingNotesSheet.tsx            # ✓ tap-to-add-notes sheet
      CalendarPickerSheet.tsx          # ✓ device-calendar picker sheet
  api/
    calendar.ts                        # ✓ syncMeetings(), saveMeetingNotes()
```

The SDK calls we lean on directly (no wrapper):

- ✓ `Calendar.requestCalendarPermissionsAsync()` -- request permission, called from
  the screen on first mount; we mirror the result in `AsyncStorage` so we don't
  re-prompt every launch.
- ✓ `Calendar.getCalendarsAsync(EntityTypes.EVENT)` -- list the user's device
  calendars for the picker screen. Result includes `id`, `title`, `source.name`
  (e.g. "iCloud", "Google"), `color`. We persist the selected `id`s in
  `AsyncStorage` under `calendar.selectedDeviceIds`.
- ✓ `Calendar.getEventsAsync(selectedIds, rangeStart, rangeEnd)` -- the only call
  inside the screen. Called with the visible date range whenever the agenda or
  day/week navigates. Each event has `id`, `title`, `startDate`, `endDate`,
  `location`, `notes`, `attendees`, `organizer`, `url`, `status` -- we hand
  this straight into the renderer.

Two places we deliberately do not abstract:

1. **No `useDeviceCalendar` hook.** ✓ Implemented this way.
   It would be a one-line wrapper. Call
   `Calendar.getEventsAsync` from a `useQuery` inside the screen. React Query
   handles cache, invalidation, and refetch on focus.
2. **No event-shape normaliser.** ✓ Implemented this way.
   The screen consumes the SDK's `Event` type
   directly. Only when we POST to the backend do we map it to the server's
   schema -- that mapping lives in `api/meetings.ts` in one function.

The one thing worth a tiny helper is the permission flow, because we want a
useful empty state when permission is denied. ✓ A 30-line `useCalendarPermission`
hook that returns `{ status, request }` is fine. Anything bigger is overreach.
Done: `NATIVE/src/features/calendar/hooks/useCalendarPermission.ts`.

**Big risk to test in Phase 0:** does
`Calendar.getEventsAsync(...)[i].attendees` actually populate on iOS for your
real Canonical / Precision Drones meetings? Apple's calendar database often
strips attendees from events whose source isn't iCloud. If it comes back empty,
the contact-match + relationship-strength loop dies and we have to fall back to
either parsing the event description or asking you to type attendees. **Spike
this for 30 minutes before committing to the full plan.**

### 3.2. Backend (rewrite calendar_app around `Meeting`)

Two endpoints replace the entire ICS-era surface:

✓ Implemented variant:

- `POST /api/calendar/staged-events/sync/` -- bulk upsert from the phone into `StagedCalendarEvent`.
- `POST /api/calendar/staged-events/<pk>/notes/` -- promote a staged row into `Meeting` and save notes.
- `GET /api/calendar/meetings/`
- `GET /api/calendar/meetings/<pk>/`

Original proposal:

**`POST /api/calendar/meetings/sync/`** -- bulk upsert from the phone.

```
{
  "meetings": [
    {
      "device_event_id": "<opaque>",
      "device_calendar_id": "<opaque>",
      "title": "...",
      "starts_at": "...",
      "ends_at": "...",
      "location": "...",
      "organizer_email": "...",
      "attendees": [{ "email": "...", "name": "...", "status": "..." }],
      "meeting_url": "...",
      "is_cancelled": false
    },
    ...
  ]
}
```

Server upserts on `(user, device_event_id)`. Returns the upserted rows with their
PKs so the phone can show server-side state inline (linked task, AI status).

**`POST /api/calendar/meetings/<pk>/notes/`** -- save the pasted Gemini summary.

```
{
  "context_slug": "canonical",
  "project_id": 42,                  # optional
  "is_one_on_one": false,
  "summary_markdown": "<the text you pasted from Gemini>",
  "notes_file_path": "notes/.../meetings.md"   # optional; server resolves if absent
}
```

Server does, **synchronously** (this is the hot path; you tap save and want
feedback):

1. Stores `summary_markdown`, `is_one_on_one`, `job_context`, `project` on
   `Meeting`. Sets `notes_saved_at = now()`.
2. Resolves `notes_file_path` if the client didn't provide one, using the
   priority in 1.2. Persists it on `Meeting.notes_file_path` so the recurring
   series remembers it.
3. Appends the summary to that file via `core.notes.write_note` (after a
   read-merge -- `default_storage` has no native append, see implementation
   note below). Block format: `## YYYY-MM-DD Title\n\n<summary>\n\n---\n`.
4. Reads `Meeting.attendees_json`, drops the user's own email + aliases,
   matches what's left against `Contact` by email (and falls back to
   case-insensitive name match). Adds matches to `Meeting.counterparties`.
   Unmatched attendees go into a JSON field for the next mobile sync to
   surface as "save as contact?" cards.
5. For each matched contact, creates one `Interaction` (type='meeting',
   sentiment='neutral', occurred_at=`meeting.starts_at`, summary=first 280
   chars of the user's paste). The existing `Interaction.save()` signal
   recomputes `relationship_strength` automatically.
6. Returns the updated `Meeting` so the client renders the new state.

**Optional second step, only if you say yes to question 11:** enqueue
`extract_action_items(meeting_id)` -- a Claude Haiku tool call against
`Meeting.summary_markdown` that returns `[{title, description}]`. Each becomes
a `Task` with `source='ai_meeting_extract'`, `status='suggested'`,
`linked_meeting=<pk>`. This is small (~$0.001/meeting at Haiku prices) and
isolated -- if you say no, we just don't write the task or the endpoint.

**Why no Gemini, no Celery for the main flow:** you already paid Gemini's bill
in Workspace. The hot path is "store text + match contacts + write file +
create interactions". All of that is fast and synchronous. The only thing
worth queuing is the optional Haiku extraction.

**Append implementation note:** `core/notes.py` `write_note` deletes and
rewrites if `overwrite=True`. We need a small `append_note(path, block)` that
does `read_note(path) or '' + block` then `write_note(..., overwrite=True)`.
Race-safe enough for a single user; if you ever go multi-user this needs an
advisory lock.

**Total backend deltas:**

- ✓ One new model `Meeting` (confirmed/pure meetings only).
- ✓ One new model `StagedCalendarEvent` (sync inbox / staging layer before confirmation).
- ✓ One new model `MeetingSuggestion` (per 1.3).
- ✓ New helpers in `core/notes.py`: `append_note`, `contact_prefix`,
  `one_on_one_path`, `loose_meeting_path`.
- New signal in `people/signals.py`: `create_contact_notes` -- mirrors
  `tasks/signals.py` to auto-create `<context>/People/<slug>/index.md` and
  `meetings.md` on Contact creation. (NOT YET DONE)
- New field on `Contact`: `slug` -- deferred; `handle` field already serves this role.
- ✓ One new FK on `Task`: `linked_meeting` (nullable, set when a
  `MeetingSuggestion` is approved).
- ✓ `Task.source` choices gain `'ai_meeting_extract'`.
- ✓ Endpoints implemented: `staged-events/sync`, `staged-events/<pk>/notes`,
  `meetings/`, `meetings/<pk>/`.
- ✓ Endpoints implemented: `meetings/suggestions/`,
  `meetings/suggestions/<pk>/approve/`,
  `meetings/suggestions/<pk>/dismiss/`.
- ✓ One Celery task `extract_meeting_suggestions(meeting_id)` (Haiku call,
  fired post-note-save).
- ✓ One skill file `media/skills/meeting_suggestion_extractor.md`.
- No Gemini integration. No backend summarisation. The Gemini summary text
  comes in via paste, gets appended to the file, then is discarded from
  memory.

### 3.3. War Room and the existing web calendar -- what happens

Decisions that follow from the rework:

- `WarRoom/CalendarPreview.tsx` switches from `getEvents()` (which read
  `CalendarEvent`) to `getMeetings()` against the new `Meeting` table. Same
  shape, smaller payload, no ICS metadata. ✓
- `ui/src/pages/Calendar/index.tsx` keeps the `react-big-calendar` view but
  reads `Meeting` instead of `CalendarEvent`. The feed sidebar and ICS upload
  button get deleted (`IcsUploadPanel.tsx`, `getFeeds`/`importIcs`/etc. in
  `calendar.api.ts` -- all gone). ✓
- **Web is read-only for events, writable for notes.** ✓ Tap a meeting on the
  web → same notes panel as mobile (paste box, context picker, project tag,
  1-on-1 toggle, attendee picker). Hits the same `meetings/<pk>/notes/`
  endpoint. So if you're at the laptop and the meeting notes are easier to
  copy from a desktop Google Doc, you can.
- ✓ Web calendar toolbar redesigned: custom compact toolbar replaces RBC default.
  Mobile: arrow nav + date label + Day/Week pill switcher in one clean row.
- ✓ Dim treatment: non-meeting-ish events (no attendees, no Meet URL, no organizer)
  render as stone-200 / stone-400 text. Visual emphasis only -- tap still opens the panel.
- ✓ Scroll-to-first-event: day view scrolls to earliest event (−30 min buffer) or 10 AM fallback.
- ✓ Time gutter font: overridden to system sans-serif, 0.65rem, stone-400 (was Times New Roman).
- ✓ No-events empty state: day view with zero events shows calendar icon + message instead of empty grid.
- ✓ CalendarSettings model + API + settings drawer + gear icon in page header; default job context pre-selected in notes form.
- The "what happens if the phone hasn't synced today" answer: web shows what
  was last synced. The web cannot create new `Meeting` rows from device data
  -- only mobile can. If you only used desktop for a day, you wouldn't see
  meetings the phone hadn't synced. Acceptable for a single-user system.

---

## 4. Phased plan (so you don't have to swallow it whole)

**Phase 0 (one PR, ~half day):**

- ✓ Install `expo-calendar` (`npx expo install expo-calendar`), rebuild.
- Add `useDeviceCalendar` hook returning today's events.
- ✓ Replace mock data in `calendar.tsx` agenda view with real device events.
- ✓ Permission prompt + empty state for "no permission".

You now have a working mobile calendar that mirrors the phone. No backend changes.

**Phase 1 (one PR, ~1 day):**

- ✓ `DeviceEventSheet.tsx`: replaces the existing detail sheet, adds a notes
  textarea, context picker, project picker, "1-on-1" toggle, save button.
- ✓ New backend model + endpoint + serializer + URL.
- ✓ Mobile POSTs notes on save. Server stores and returns the saved meeting; no AI yet.

Status note: implemented with the staging split, so sync writes to `StagedCalendarEvent`
first and note-save promotes into `Meeting`.

You now have a "log meeting" loop. AI is faked.

**Phase 2 (one PR, ~1 day):**

- Celery task: Gemini summary, attendee match, `Interaction` creation, file write.
- Skill file: `media/skills/meeting_summariser.md` with the fixed JSON schema.
- Mobile shows the summary inline once it lands (poll every 5s for 30s after save,
  then stop -- avoid a websocket).

You now have the actual product moment: paste, watch the score move.

**Phase 3 (out of this plan, but on the roadmap):**

- Suggested-tasks tab in mobile + web.
- Pending-contact suggestions modal (the "save unknown attendee as contact" flow).
- The ICS vs device-calendar dedupe (only if you outgrow option A).
- The bidirectional file-edit sync (only if you actually want it).

---

## 5. Open questions for you, before Sonnet starts

Settled, leaving here for the record:

- **Drop ICS, rework the schema around `Meeting`.** Confirmed.
- **Use `expo-calendar` directly, no custom abstraction layer.** Confirmed.
- **Read-only against the device calendar; no writes ever.** Confirmed (0A).
- **No separate suggested-tasks table; extend `Task`.** I asserted this; you
  haven't pushed back. Treating as agreed unless you object.

Settled by recent messages:

- **Backend doesn't run Gemini.** You paste the Gemini-Workspace summary into
  the UI. Backend stores and routes only.
- **Project meetings file is auto-created** by `tasks/signals.py` already; we
  append, we don't redefine the path.
- **Recurring series remember the file path** chosen on the first occurrence
  and propose it for every following one.
- ✓ **Markdown file is the source of truth for summaries.** No
  `summary_markdown` column on `Meeting`. The Meeting row stores
  `notes_file_path` and `notes_saved_at` only. The summary text exists on
  disk, not in the DB.
- ✓ **1-on-1 paths are `<context>/People/<contact-slug>/meetings.md`**, mirroring
  the project pattern. New `people/signals.py` auto-creates `index.md` and
  `meetings.md` per contact, the same way `tasks/signals.py` does for
  projects.
- **Action items get their own `MeetingSuggestion` model**, separate from
  `Task`, with its own UI table. Approving creates a `Task`. (Q11 settled.)
- **Reading the linked Google Doc/Sheet is not possible via expo-calendar.**
  V1 is manual paste. Phase 4 (out of scope here) is Google Drive API.
- **Q1 settled:** if device strips attendees, the notes sheet has a manual
  attendee picker. Spike still useful for tuning the default UX, not a gate.
- **Q10 settled:** web is read-only for events but writable for notes (same
  paste flow as mobile).
- **ICS removed completely.** No conditional path. `IcsUploadPanel`, the feed
  sidebar, `getFeeds`, `importIcs`, all related models and migrations -- gone.

Still open, please answer:

1. ~~Phase 0 spike result~~ -- **settled.** Manual attendee picker covers
   the stripped-attendee case.
2. ~~Wipe vs migrate~~ -- **settled.** Wipe. Migration drops the four ICS
   tables outright.
3. ~~File path resolution order~~ -- **settled.** Recurring memory → project
   tag → 1-on-1 toggle → loose default. Edit button on the sheet always lets
   you override with one of the four resolved paths or a custom path.
4. ~~1-on-1 toggle pre-tick~~ -- **settled.** Pre-tick when device gave us
   exactly 2 attendees. Never auto-save. Plus: server falls back to fuzzy
   "previous meeting with same title + organiser" lookup when iOS strips
   recurrence data; manual "Copy settings from..." button handles the rest.
5. ~~Standups~~ -- **settled.** Always create one neutral `Interaction` per
   matched attendee on note save. Accept the mild inflation. No special
   standup detection or toggle.
6. ~~Calendar picker UX~~ -- **settled.** Mandatory picker on first launch
   (after iOS permission prompt). Settings tab lets you add/remove device
   calendars later.
7. ~~"Meeting" filter~~ -- **settled.** Show every event on the agenda. The
   "meeting-ish" heuristic (`attendees.length > 0` OR `notes` contains
   `meet.google.com` OR `organizer_email` is set and isn't the user's) only
   controls **visual emphasis**, not interaction: meeting-ish rows render
   normally, the rest render dim. Tap on any row opens the notes sheet --
   the dim treatment is informational, not gating. Same behaviour on mobile
   and web.
8. **Where should the saved summary surface?** Event sheet only, or also War
   Room? I'd say both -- War Room's `CalendarPreview.tsx` is the right surface
   for the morning briefing pull.
9. **Permissions copy for iOS:** "ADAM reads your calendar so you can
   capture meeting notes inline. It never adds or modifies events." Second
   sentence is load-bearing given rule 0A.1 -- keep it?
10. ~~Web read-only~~ -- **settled.** Web read-only for events, writable for
    notes (same paste flow).
11. ~~Action items extraction~~ -- **settled.** Yes, Haiku extraction into the
    new `MeetingSuggestion` model.
12. ✓ **Unknown attendees** (emails not matched to any `Contact`): shown inline
    in `AttendeeList` with "+ Save as contact" buttons. Settled: inline is correct,
    not asynchronous War Room cards.
13. ✓ **Google Doc deep link in the meeting sheet (option 2 from 1.7)** -- added.
    EventDetailSheet parses event.note for a docs.google.com URL and shows
    an "Open meeting notes in Google Docs" button.
14. ✓ **`MeetingSuggestion` UI scope:** global "Pending suggestions" screen built
    (`PendingSuggestionsScreen`), badge count shown on "Actions" button in
    CalendarScreen header. Approve/dismiss with group-by-meeting layout.

---

## 6. What I'd start writing tomorrow if you said go

**Step 0 (do this first, do not skip):** the attendee spike. Don't install
anything new. Don't write a model. Sonnet should:

- ✓ Install `expo-calendar`.
- Add a single button to `calendar.tsx` that calls
  `Calendar.requestCalendarPermissionsAsync()`, then
  `Calendar.getEventsAsync(allCalendarIds, today, today+1d)`, then
  `console.log(JSON.stringify(events.map(e => ({title: e.title, attendees:
  e.attendees})), null, 2))`.
- Show me the output.

If `attendees` is populated, we're green-lit for the rest of the plan. If
`attendees` is `null` or `undefined` for the meetings that matter, we stop and
redesign the input layer before writing the backend.

**Phase 0 (after spike, ~half day):**

- ✓ Calendar picker screen (which device calendars to include).
- ✓ `calendar.tsx` reads device events with
  `Calendar.getEventsAsync` and replaces the mock `CALENDAR_EVENTS` data.
- ✓ Permission empty state.
- No backend changes yet.

**Phase 1 (~1 day):**

- ✓ Backend rework: drop the ICS models, add `Meeting`, add the sync/save endpoints.
  Implemented with `StagedCalendarEvent` + `Meeting`.
- ✓ Mobile `MeetingNotesSheet` with the textarea, context picker, project picker,
  1-on-1 toggle.
- ✓ POST notes path. AI is faked; server stores raw notes only and returns success.

**Phase 2 (~1 day):**

- ✓ Attendee match + `Interaction` creation on note-save (synchronous in the
  POST handler, not Celery -- acceptable for single user).
- ✓ File write via `prepend_note` at note-save time.
- ✓ Haiku extraction → `MeetingSuggestion` rows via `extract_meeting_suggestions`
  Celery task (fired after note-save).
- Remaining: `people/signals.py` contact note auto-creation (index.md + meetings.md).

**Phase 3 (out of this plan):**

- ✓ Web rework to read `Meeting` instead of `CalendarEvent`.
- ✓ Web suggestions page `/ui/suggestions/`: table grouped by meeting, approve/dismiss per row, source-excerpt expand.
- ✓ Pending-contact suggestions: inline "Save as contact" on AttendeeList (both web + mobile).
- Web notes panel: paste notes for a confirmed Meeting on the web (same flow as mobile). (NOT YET DONE)
- War Room CalendarPreview: surface `notes_saved_at` and `notes_file_path` alongside today's meetings. (NOT YET DONE)
