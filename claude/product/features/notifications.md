# Notification System

## Notification Schedule

| Time | Type | Example copy |
|------|------|-------------|
| 7:00 AM | Morning briefing | "Good morning. 2 stale PRs, a call at 10 AM, and you haven't responded to your mother since Tuesday." |
| Midday | Drift detection | "No activity for 2 hours. Want to start a focus session?" |
| Afternoon | Follow-up nudges | "That PR you were waiting on? 2 days. Want to send a nudge?" |
| 8:00 PM | Evening review | "Let's close out the day. 4 villains defeated." |
| Smart triggers | Context-based | Missed deadline, unread PR comment, meeting in 15 min |

## Tone Rules (Non-Negotiable)

Notifications are from a **coach, not a boss**. Every notification must pass this check:
- Does this shame the user? → Rewrite it.
- Does it judge or criticise? → Rewrite it.
- Does it motivate without pressure? → Ship it.

**Good examples:**
- "Hey, that PR has been quiet for 2 days. Want to send a nudge?"
- "No activity for 2 hours — want to sit down together on something?"
- "That KCAA memo has been waiting. 25 minutes would make a dent."

**Bad examples (banned):**
- "You haven't done anything in 2 hours."
- "You missed your deadline."
- "You haven't contacted Leo in 5 days."

## Quiet Hours

- Default: 10 PM – 7 AM
- User-configurable in Settings
- Urgent items (meeting in 15 min, critical deadline) override quiet hours
- Urgency threshold is `priority: 5` or deadline within 1 hour

## Notification Types

| Type | Channel | Action buttons |
|------|---------|---------------|
| Morning briefing | Push notification | "Open War Room" |
| Focus nudge | Push notification | "Start 25 min" / "Not now" |
| Follow-up reminder | Push notification | "Draft reply" / "Snooze 1h" / "Done" |
| Meeting prep | Push notification | "Open notes" / "Dismiss" |
| Stale item | Push notification | "Reschedule" / "Archive" / "Snooze" |
| Evening debrief | Push notification | "Review day" / "Later" |

All notifications deep-link to the relevant screen.

## Adaptive Frequency

The system learns from which notifications the user engages with and which they ignore:
- NER (Notification Engagement Rate) tracked per notification type
- 60-100%: keep as-is
- 30-59%: adjust timing or copy
- 0-29%: reduce frequency or disable

Analysed weekly by `system_evolution.md` skill.

## Delivery Stack

- Expo Notifications (Firebase/APNs) for mobile push
- Django Channels for in-app real-time alerts (web)
- `send_notification` Celery task handles delivery scheduling
