# Focus Timer

## Flow

1. **Villain selection:** "What villain are we defeating?" — shows top 3 priorities as selectable cards
2. **Timer active:** Circular timer (25 / 45 / custom minutes), thin progress bar below task title
3. **Session complete:** Completion report + "Start another?" button

## Timer Screen (Minimal Design)

- Clean white background
- Large circular timer, numbers in bold Inter
- Task title above timer (with 4px left border in job color)
- Thin progress bar below task title showing damage dealt
- "Log Distraction" button — small, unobtrusive, doesn't stop the timer
- "I need a break" link — pauses timer, starts 5-minute break countdown
- No health bars, no dramatic animations during the session — calm focus environment

## Distraction Logging

Tapping "Log Distraction" opens a quick picker (doesn't stop the timer):
- YouTube
- Phone call
- Social media
- Procrastination
- Other

Distractions are logged to `log_distraction` tool call and included in the session report.

## Completion

**"Villain Defeated!"** (if completed) — green checkmark with brief scale animation, one-line copy.

**"Session ended"** (if stopped early) — neutral tone, no shame language.

**Session report card:**
- Planned time vs actual time
- Distractions logged (with icons and counts)
- Damage dealt to villain (% of task estimated time completed)
- XP earned

## Celery Integration

Focus sessions are saved to Django via:
- `start_focus_session` → creates `FocusSession` record
- `log_distraction` → adds to session record
- `end_focus_session` → closes session, triggers `compute_focus_metrics` Celery task

## Auto-Break Reminders

After sessions > 45 minutes, a gentle prompt: "You've been at it for a while. 5-minute break?" — prevents burnout hyperfocus cycles.

## Villain Framing in Copy (Language Only)

| Action | UI copy |
|--------|---------|
| Start | "Attack this villain" |
| In progress | "Dealing damage..." |
| Complete (normal) | "Villain Defeated!" |
| Complete (boss) | "Boss Defeated." |
| Stopped early | "Session ended. You showed up." |
| Break reminder | "Take a breath. The villain will wait." |
