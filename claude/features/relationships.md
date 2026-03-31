# Relationship Tracker — Sally's Rule

Inspired by Sally's advice: keep tabs with people throughout the cycle, ping them proactively, and use follow-ups as a chance to learn what they're working on.

## Core Concept

Every person in the system has a **relationship strength score (0-100)** based on:
- Recency of last contact (40% weight)
- Interaction frequency (30% weight)
- Sentiment of recent interactions (30% weight)

Score ranges:
| Range | Status | Action |
|-------|--------|--------|
| 80-100 | Green — healthy | Maintain |
| 60-79 | Orange — drifting | Schedule a ping |
| 40-59 | Red — at risk | Priority follow-up |
| 0-39 | Dark red — neglected | Urgent |

## Per-Person Tracking

Each contact record includes:
- Last contact date
- Topics discussed (JSONB tags)
- Sentiment trend (positive / neutral / negative)
- Follow-up reminder date
- Relationship strength score
- Effort log (outreach attempts where they didn't respond)

## Effort Logging

If you call someone and they don't pick up — that is logged as effort, not failure.

`log_interaction` with `type: no_response` and `effort_logged: true`:
- Counts toward relationship health (you tried)
- Counts toward the OES (Outreach Effort Score) metric
- Scheduled retry is auto-created

The system tracks your persistence and rewards it.

## Mind Map Dashboard

Default view on the People screen:
- Network/node graph visualisation
- Each node = a person (name + initials avatar)
- Proximity to center = recency of interaction
- Node size = interaction frequency
- Node color = relationship strength score (green/orange/red)
- Nodes drift outward as contact becomes stale
- Tapping a node opens the person detail slide-in panel

## Manager Briefings (Proactive Visibility)

Auto-generate "no-ask" briefings for managers:
- Format: 3-5 bullet points (highlights + blockers only)
- Scannable in under 60 seconds
- Send **before** they ask for updates

This is how you solve the Canonical visibility problem.

## Sentiment Tracking

Positive interactions (thank-yous, approvals, compliments received) are flagged and stored as "impact memories" — used in monthly summary to reinforce confidence.

## Follow-Up Intervals

| Relationship type | Check-in frequency |
|-------------------|--------------------|
| Close colleagues (daily context) | Every 2 weeks |
| Managers | Every 2-4 weeks |
| Precision Drones partners | Every week on open items |
| Clients | Within 48h of any open ask |
| Family | As appropriate (personal context) |

These are defaults. The system learns from actual patterns via `system_evolution.md`.
