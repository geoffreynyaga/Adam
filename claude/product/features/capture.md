# Capture Engine

Fast input, zero friction. The most important feature in the entire app.

## Goal

Task creation in under 3 seconds or 3 taps. The ADHD brain will abandon the capture flow if there is any friction.

## Input Modes

| Mode | Interface | Processing |
|------|-----------|------------|
| Text | Chat FAB → bottom sheet → type | `input_processor.md` skill classifies intent |
| Voice | Mic button in chat → on-device or Whisper API | `voice.md` skill cleans + extracts intent |
| Link | Paste URL (GitHub PR, JIRA ticket, doc) | Metadata extracted, task created with source link |
| Auto-capture | GitHub webhooks, JIRA sync, Calendar events | Background Celery jobs — no user action needed |

## Voice Pipeline

```
Speech → on-device STT (Expo Speech / Web Speech API)
       → cleaned by voice.md skill (filler words removed, intent extracted)
       → input_processor.md classifies intent
       → tool call (create_task / log_interaction / create_note / etc.)
```

For longer recordings (> ~30 seconds): upload audio → Whisper API server-side via `transcribe_voice` Celery task.

## Output Format

Every capture produces a structured entry:

```json
{
  "type": "task | meeting | reminder | note | interaction | mood_update",
  "title": "...",
  "job_context": "canonical | precision_drones | personal",
  "topic_tags": ["PR", "meeting", "email", ...],
  "deadline": "YYYY-MM-DD (optional)",
  "confidence": 0.0-1.0
}
```

## The Capture Endpoint

`POST /api/v1/capture/`

Accepts raw text, voice transcript, or structured data. The `capture` Django app routes to the `intelligence` app for processing. The intelligence app:

1. Loads `input_processor.md` skill
2. Classifies intent
3. Calls the appropriate tool (or `flag_for_review` if confidence < 0.7)
4. Returns the created/updated object to the client

## Quick Capture UX

The chat FAB is always visible on every screen. Tapping it opens the bottom sheet. This is the primary capture interface on both web and mobile.

"Remind me to call Leo after lunch" → AI creates a task with deadline at 1 PM, tagged `personal`, and responds with the inline task card for confirmation.

## Auto-Capture Sources

- **GitHub:** Webhooks for PR comments, new issues labelled `documentation`, review requests
- **JIRA:** Celery periodic task polls for epic progress and new tickets
- **Calendar:** Read-only calendar events pulled in, meeting prep tasks auto-created 15 min before
