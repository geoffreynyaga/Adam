# Metrics, Gamification & Performance Dashboard

See `reference/metrics-formulas.md` for all 45 formula definitions with targets and calculation frequencies.

---

## Performance Dashboard

### Big Numbers (Top Row)

Three large stat cards:
- **Tasks Defeated** — total this week (with green accent and sword icon in copy)
- **Focus Hours** — total this week
- **EF Debt Score** — Executive Function Debt (lower is better; color-coded green/amber/red)

### Dual-Job Balance Table

Side-by-side comparison:

| Metric | Canonical | Drones | Personal |
|--------|-----------|--------|----------|
| Tasks completed | — | — | — |
| Completion rate | — | — | — |
| Focus hours | — | — | — |
| Backlog size | — | — | — |

Each column header uses the muted job-context color.

### Charts Section

- Task completion trend (last 30 days) — line chart, color-coded by job context
- Mood/energy pattern — sparkline or calm bar chart correlating mood (0-5) with task completion rate
- Response time trend — how fast you're responding to people and PRs over time

Mood entries support:
- score from 0-5
- optional free-text comment
- either a named part of day or a start/end time window

This keeps the signal useful for correlation without turning check-ins into a heavy journaling task.

---

## Executive Function Debt (EFD)

```
EFD = (Stale_Items × 5) + (Overdue_Tasks × 10) + (Unanswered_Messages × 3)
      + (Missed_Follow-Ups × 8) + (Avoided_Tasks × 7)
```

| Score | Status |
|-------|--------|
| 0-50 | Manageable |
| 51-100 | Moderate |
| 101-200 | High — intervention suggested |
| 200+ | Critical — Emergency Mode trigger |

This turns "feeling overwhelmed" into a concrete, attackable number.

---

## Gamification

### Points

- Task completion: points proportional to priority (priority 5 = 50 pts, priority 1 = 10 pts)
- Focus session completion: 20 pts per 25-minute session
- Mood check-in: 5 pts
- Effort logging (even failed outreach): 10 pts — effort always counts
- Stale item cleared: 15 pts

### Streaks

- Flexible streaks: missing a single day does NOT reset the streak
- The streak tracks consistency over perfection (uses a rolling 7-day window)
- "Current streak" and "longest streak" both tracked

### Level Progression

- XP accumulates from all point-earning actions
- Level thresholds increase progressively
- Level-up = brief animation moment + copy: "Level [N] reached."
- Current level badge visible on War Room header

### Achievement Badges

Grid on the Metrics screen. Earned badges in full color; unearned as dim outlines with "?" label.

Examples:
- "First Villain Defeated"
- "7-Day Consistency"
- "Boss Slayer" (completed a boss task)
- "Zero Debt Week" (EFD under 20 for a full week)
- "Follow-Up Champion" (80%+ FUC for the month)

### Fast-Win Prompts

"2 tasks left to close today" — surfaces near the end of the day to trigger completion momentum.

---

## AI Impact Score (AIS)

Composite metric measuring how much Nyaga is actually improving your life:

```
AIS = (Response_Time_Improvement × 30)
    + (Backlog_Improvement × 30)
    + (Completion_Improvement × 20)
    + (Mood_Improvement × 20)
normalized 0-100
```

| Range | Interpretation |
|-------|----------------|
| 70-100 | Highly effective |
| 40-69 | Moderate impact |
| 10-39 | Slight impact |
| < 10 | Not effective — review skill files |

Shown prominently on the Metrics screen. This is the "is the app worth it?" number.

---

## Exportable Reports

**Weekly (generated Sunday 6 PM):**
- Wins, misses, improvement suggestions
- Work-life balance table
- Relationships nurtured
- AI suggestion acceptance rate

**Monthly (generated 1st of month):**
- Value map update reminder (DOCPR)
- Relationship nurturing scores
- Overall productivity trend
- Behavioural profile changes
- System evolution notes (skill files updated)

Reports saved to `media/exports/YYYY-MM-DD-type.md` and available for Google Docs export.
