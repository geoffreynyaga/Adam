# Calendar Sync Plan

## Goal

Import one or more ICS calendars into ADAM, save normalized meetings to the database, and keep those meetings updated when the same ICS files are uploaded again later.

This plan is intentionally limited to:

- the ICS workflow
- the core Django models
- the upsert and update procedure

## ICS workflow

### Operating model

- Each team calendar is saved once as a `CalendarFeed`.
- The user uploads the same feed again whenever a fresh ICS export is available.
- Each upload creates an import batch.
- The import batch parses VEVENT entries and upserts them into `CalendarEvent`.
- Existing events are updated in place rather than deleted and recreated.

This preserves:

- stable event IDs
- linked meeting notes
- summaries
- manual context overrides

### Supported inputs

- one `.ics` file upload
- multiple `.ics` file uploads in one action
- optional `.zip` containing ICS files later if needed

### Feed model in practice

Treat each ICS file source as a separate feed, for example:

- Canonical team calendar
- Precision Drones leadership calendar
- Personal calendar

Each feed should have:

- a name
- an optional default `JobContext`
- an active/inactive flag

### Import flow

1. User selects an existing feed or creates a new feed.
2. User uploads the latest ICS file for that feed.
3. Django stores the uploaded file and creates a `CalendarImportBatch`.
4. Django parses all VEVENT entries from the ICS.
5. Django normalizes the event payload.
6. Django upserts rows into `CalendarEvent`.
7. Django marks events missing from the latest import as absent or cancelled, instead of deleting them immediately.

### What to extract from ICS per meeting

Store what is consistently useful for planning.

Common fields available in ICS:

- `UID`
- `SUMMARY`
- `DESCRIPTION`
- `LOCATION`
- `DTSTART`
- `DTEND`
- `STATUS`
- `TRANSP`
- `ORGANIZER`
- `ATTENDEE`
- `URL`
- `SEQUENCE`
- `DTSTAMP`
- `LAST-MODIFIED`
- `RECURRENCE-ID`
- `RRULE`
- `EXDATE`

Normalize these into:

- title
- description
- location
- starts_at
- ends_at
- timezone
- is_all_day
- status
- busy_status
- organizer_email
- attendee_count
- attendees_json
- meeting_url
- is_recurring
- recurrence_id
- raw ICS payload JSON
- normalized event JSON

## Models

### `CalendarFeed`

One saved calendar source per team/calendar.

Suggested fields:

- `user` FK
- `name`
- `slug`
- `source_type` enum: `ics_upload`
- `default_job_context` FK to `core.JobContext`, nullable
- `timezone`, nullable
- `is_active`
- `created_at`
- `updated_at`

Purpose:

- keeps a stable identity for each team calendar
- lets the same ICS source be uploaded repeatedly
- holds default context mapping

### `CalendarImportBatch`

One row per upload.

Suggested fields:

- `feed` FK to `CalendarFeed`
- `uploaded_file`
- `uploaded_file_name`
- `uploaded_file_size_bytes`
- `uploaded_file_sha256`
- `status` enum: `running`, `success`, `partial`, `failed`
- `events_seen_count`
- `events_created_count`
- `events_updated_count`
- `events_unchanged_count`
- `events_missing_count`
- `error_text`
- `started_at`
- `finished_at`

Purpose:

- audit uploads
- diagnose bad files
- track what changed on each import

### `CalendarEvent`

One normalized event row per logical meeting instance.

Suggested fields:

- `user` FK
- `feed` FK to `CalendarFeed`
- `last_import_batch` FK to `CalendarImportBatch`, nullable
- `ical_uid`
- `recurrence_id`, nullable
- `sequence`, nullable
- `dtstamp`, nullable
- `last_modified_at`, nullable
- `title`
- `description`
- `location`
- `starts_at`
- `ends_at`
- `timezone`
- `is_all_day`
- `is_recurring`
- `status`
- `busy_status`
- `organizer_email`
- `attendee_count`
- `attendees_json`
- `meeting_url`
- `job_context` FK to `core.JobContext`, nullable
- `context_source` enum: `feed_default`, `manual`, `ai_inferred`
- `provider_payload_json`
- `normalized_payload_json`
- `source_fingerprint`
- `is_cancelled`
- `is_missing_from_latest_import`
- `starts_on_date`
- `created_at`
- `updated_at`

Identity rule:

- primary key for matching should be `feed + ical_uid + recurrence_id`
- if `recurrence_id` is empty, treat it as the base event instance
- keep a fallback `source_fingerprint` for bad ICS files that do not give reliable IDs

### `CalendarEventAnalysis`

One optional analysis row per event.

Suggested fields:

- `event` OneToOne FK to `CalendarEvent`
- `note_file_path`
- `raw_notes_markdown`
- `summary_markdown`
- `recommendations_markdown`
- `next_steps_json`
- `created_at`
- `updated_at`

Purpose:

- holds meeting notes and summaries
- keeps note linkage stable even when the event is re-imported

## Upsert and update procedure

### Matching strategy

For each VEVENT in an uploaded ICS file:

1. Read `UID`.
2. Read `RECURRENCE-ID` if present.
3. Look up an existing `CalendarEvent` by `feed + ical_uid + recurrence_id`.
4. If no match is found, optionally try a fallback fingerprint match.

### Create path

If no existing event matches:

1. Normalize the ICS event.
2. Create a new `CalendarEvent` row.
3. Set `last_import_batch` to the current batch.
4. Apply feed default context if available.

### Update path

If an existing event matches:

1. Compare `SEQUENCE`, `LAST-MODIFIED`, and normalized payload.
2. If the incoming event is newer or materially different, update the existing row.
3. Do not replace the row itself.
4. Preserve:
   - `job_context` when `context_source` is `manual`
   - linked notes and summaries
   - existing primary key
5. Update `last_import_batch`.

### Unchanged path

If the event matches and nothing relevant changed:

1. Leave the row content as-is.
2. Update import statistics only.

### Missing event path

After processing all VEVENTs in the uploaded file:

1. Find existing future events for the same feed that were not seen in this batch.
2. Mark them as `is_missing_from_latest_import = true`.
3. If the ICS explicitly indicates cancellation, also set `is_cancelled = true`.
4. Do not hard-delete them.

This is safer than full rewrite because calendars change and exports are not always perfectly complete.

### Why not complete rewrites

Do not delete all meetings for a feed and recreate them on every upload.

That would break:

- event-linked notes
- summaries
- manual context fixes
- stable references from the UI

Upsert is the correct default.

## Default behavior

- ICS upload only
- one saved feed per calendar/team
- one import batch per upload
- one normalized event row per logical event instance
- upsert by `feed + UID + RECURRENCE-ID`
- preserve notes and manual edits across re-imports
- mark missing events instead of deleting them