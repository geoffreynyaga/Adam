# Nyaga: Metrics & Calculation Framework

## Executive Summary

This document defines all calculable metrics, formulas, and weights for the Nyaga ADHD productivity system. These formulas enable the AI to quantify progress, detect patterns, and provide data-driven coaching. All metrics are designed to be **computed from structured data** stored in PostgreSQL and can be **queried by LLMs** for analysis and reporting.

---

## 1. Core Metric Categories

| Category | Metrics Count | Primary Purpose | Update Frequency |
|----------|---------------|-----------------|------------------|
| Task & Performance | 8 | Measure productivity output | Real-time + Daily |
| Mood & Energy | 6 | Track emotional/cognitive state | Per-session + Daily |
| Behavior Change | 7 | Measure habit formation & ADHD improvement | Weekly + Monthly |
| Work-Life Balance | 5 | Dual-job & personal life alignment | Daily + Weekly |
| Relationship Health | 6 | Track connection maintenance & visibility | Weekly + Monthly |
| System Effectiveness | 5 | Measure AI impact & feature utility | Weekly + Monthly |
| ADHD-Specific | 8 | Executive function, overwhelm, stale items | Real-time + Daily |
| **Total** | **45** | | |

---

## 2. Task & Performance Metrics

### 2.1 Task Completion Rate (TCR)

**Purpose:** Measures how many planned tasks are actually completed.

**Formula:**
```
TCR = (Tasks_Completed / Tasks_Planned) × 100

Where:
- Tasks_Completed = Count of tasks marked done within planned timeframe
- Tasks_Planned = Count of tasks scheduled for the period
```

**Weights:**
| Task Priority | Weight |
|---------------|--------|
| Boss Task (Hardest) | 3.0× |
| High Priority | 2.0× |
| Medium Priority | 1.5× |
| Low Priority | 1.0× |

**Weighted TCR:**
```
WTCR = Σ(Task_Completed_i × Weight_i) / Σ(Task_Planned_i × Weight_i) × 100
```

**Target:** 60-80% (ADHD-realistic; 100% indicates under-planning)

---

### 2.2 Response Time Score (RTS)

**Purpose:** Measures how quickly you respond to messages, PRs, emails, and follow-ups.

**Formula:**
```
RTS = 100 - (Avg_Response_Time_Hours / Target_Response_Time_Hours × 50)

Where:
- Avg_Response_Time_Hours = Mean time from received to responded
- Target_Response_Time_Hours = 24 hours (adjustable per context)
- Capped at 0-100
```

**Context-Specific Targets:**
| Context | Target Response Time | Weight in Overall RTS |
|---------|---------------------|----------------------|
| Canonical PR Comments | 48 hours | 25% |
| Canonical Mattermost | 24 hours | 20% |
| Precision Drones Partners | 24 hours | 25% |
| Family/Personal | 48 hours | 15% |
| General Email | 72 hours | 15% |

**Overall RTS:**
```
RTS_Overall = Σ(RTS_Context_i × Weight_i)
```

**Target:** 70+

---

### 2.3 Focus Session Quality (FSQ)

**Purpose:** Measures the quality of focus sessions, accounting for distractions and completion.

**Formula:**
```
FSQ = (Planned_Time / Actual_Time) × Completion_Bonus × Distraction_Penalty

Where:
- Planned_Time = Intended focus duration (minutes)
- Actual_Time = Actual duration (minutes)
- Completion_Bonus = 1.2 if task completed, 1.0 if not
- Distraction_Penalty = 1.0 - (Distraction_Count × 0.1), min 0.5
```

**Example:**
```
Planned: 45 min, Actual: 50 min, Task Completed: Yes, Distractions: 2
FSQ = (45/50) × 1.2 × (1.0 - 0.2) = 0.9 × 1.2 × 0.8 = 0.864 = 86.4%
```

**Target:** 75%+

---

### 2.4 Backlog Health Index (BHI)

**Purpose:** Quantifies the state of your backlog (the "Executive Function Debt").

**Formula:**
```
BHI = 100 - [(Stale_Items × 2) + (Overdue_Items × 3) + (Total_Backlog / 50 × 10)]

Where:
- Stale_Items = Items untouched for 7+ days
- Overdue_Items = Items past deadline
- Total_Backlog = All open tasks
- Capped at 0-100
```

**Weights:**
| Backlog Age | Multiplier |
|-------------|------------|
| 0-3 days | 1.0× |
| 4-7 days | 1.5× |
| 8-14 days | 2.0× |
| 15-30 days | 3.0× |
| 30+ days | 5.0× |

**Target:** 60+ (Below 40 indicates critical overwhelm)

---

### 2.5 Task Velocity (TV)

**Purpose:** Measures tasks completed per unit time, trended over weeks.

**Formula:**
```
TV_Weekly = Tasks_Completed_Week / 7

TV_Trend = (TV_Current_Week - TV_Average_4_Weeks) / TV_Average_4_Weeks × 100

Interpretation:
- Positive = Improving velocity
- Negative = Declining velocity
- ±10% = Stable
```

**Target:** Stable or positive trend

---

### 2.6 Priority Alignment Score (PAS)

**Purpose:** Measures if you're working on the right things (high-priority first).

**Formula:**
```
PAS = (High_Priority_Completed / Total_Completed) × 100

Where:
- High_Priority_Completed = Boss + High priority tasks done
- Total_Completed = All tasks completed
```

**Target:** 40-60% (Realistic; 100% means you're only doing hard things)

---

### 2.7 Deadline Adherence Rate (DAR)

**Purpose:** Tracks how often you meet hard deadlines.

**Formula:**
```
DAR = (Tasks_Deadline_Met / Tasks_With_Deadlines) × 100
```

**Weights:**
| Deadline Type | Weight |
|---------------|--------|
| External (Client/Manager) | 3.0× |
| Internal (Self-imposed) | 1.5× |
| Soft (Nice-to-have) | 1.0× |

**Weighted DAR:**
```
WDAR = Σ(Deadline_Met_i × Weight_i) / Σ(Deadline_Total_i × Weight_i) × 100
```

**Target:** 80%+

---

### 2.8 Task Initiation Latency (TIL)

**Purpose:** Measures time from task creation to first action (procrastination indicator).

**Formula:**
```
TIL_Avg = Σ(Task_First_Action_Time - Task_Creation_Time) / Total_Tasks

TIL_Score = 100 - (TIL_Avg_Hours / 24 × 50), capped 0-100
```

**Interpretation:**
| TIL Score | Meaning |
|-----------|---------|
| 80-100 | Excellent initiation |
| 60-79 | Good |
| 40-59 | Moderate procrastination |
| 0-39 | Severe initiation problems |

**Target:** 60+

---

## 3. Mood & Energy Metrics

### 3.1 Daily Mood Score (DMS)

**Purpose:** Aggregates mood check-ins into a daily score.

**Formula:**
```
DMS = (Σ(Mood_Check-in_i × Time_Weight_i)) / Σ(Time_Weight_i)

Where:
- Mood_Check-in = 1-5 scale (1=Very Low, 5=Very High)
- Time_Weight_i = Hours since previous check-in (gives more weight to longer periods)
```

**Example:**
```
Morning (8 AM): Mood 3, Weight 4 hours
Afternoon (12 PM): Mood 4, Weight 6 hours
Evening (6 PM): Mood 3, Weight 5 hours

DMS = (3×4 + 4×6 + 3×5) / (4+6+5) = (12+24+15) / 15 = 51/15 = 3.4
```

**Target:** 3.5+ average

---

### 3.2 Mood Volatility Index (MVI)

**Purpose:** Measures mood stability (high volatility = emotional dysregulation).

**Formula:**
```
MVI = Standard_Deviation(Mood_Check-ins_Daily)

Interpretation:
- 0.0-0.5 = Very Stable
- 0.6-1.0 = Stable
- 1.1-1.5 = Moderate Volatility
- 1.6-2.0 = High Volatility
- 2.0+ = Extreme Volatility (flag for review)
```

**Target:** <1.5

---

### 3.3 Energy Pattern Score (EPS)

**Purpose:** Identifies optimal work windows based on energy levels.

**Formula:**
```
EPS_TimeSlot = Avg_Energy_Rating_for_TimeSlot

Where TimeSlots are:
- Morning (6 AM - 12 PM)
- Afternoon (12 PM - 6 PM)
- Evening (6 PM - 10 PM)
- Night (10 PM - 6 AM)
```

**Usage:** AI schedules hard tasks during high-EPS windows.

**Target:** Identify top 2 energy windows per day

---

### 3.4 Mood-Task Correlation (MTC)

**Purpose:** Identifies which task types improve or drain mood.

**Formula:**
```
MTC_TaskType = Avg_Mood_After_TaskType - Avg_Mood_Before_TaskType

Interpretation:
- Positive = Task type energizes you
- Negative = Task type drains you
- Near Zero = Neutral impact
```

**Example:**
```
MTC_PR_Reviews = 2.8 - 3.5 = -0.7 (Draining)
MTC_Drone_Hardware = 4.2 - 3.5 = +0.7 (Energizing)
```

**Usage:** AI suggests more energizing tasks when mood is low.

---

### 3.5 Recovery Rate (RR)

**Purpose:** Measures how quickly you recover from low-mood episodes.

**Formula:**
```
RR = Hours_To_Return_To_Baseline_Mood

Where:
- Baseline_Mood = Your 30-day average mood score
- Measured from mood dip (< baseline - 1) to return to baseline
```

**Target:** <24 hours

---

### 3.6 Emotional Load Index (ELI)

**Purpose:** Quantifies cumulative emotional strain from tasks and interactions.

**Formula:**
```
ELI = Σ(Task_Difficulty × Mood_Impact × Time_Spent)

Where:
- Task_Difficulty = 1-5 scale
- Mood_Impact = Negative MTC score for task type (if positive, use 0)
- Time_Spent = Hours on task
```

**Daily ELI Target:** <50 (Above 75 indicates high burnout risk)

---

## 4. Behavior Change Metrics

### 4.1 Habit Formation Score (HFS)

**Purpose:** Tracks consistency of new habits (e.g., daily mood check-ins, focus sessions).

**Formula:**
```
HFS = (Days_Habit_Completed / Days_Tracked) × 100 × Streak_Bonus

Where:
- Streak_Bonus = 1.0 for 0-6 days, 1.1 for 7-13 days, 1.2 for 14-29 days, 1.3 for 30+ days
```

**Target:** 70%+ with 1.2+ streak bonus

---

### 4.2 Procrastination Reduction Rate (PRR)

**Purpose:** Measures improvement in task initiation over time.

**Formula:**
```
PRR = (TIL_Avg_Month_1 - TIL_Avg_Current_Month) / TIL_Avg_Month_1 × 100

Interpretation:
- Positive = Reducing procrastination
- Negative = Increasing procrastination
- 0 = No change
```

**Target:** Positive trend month-over-month

---

### 4.3 AI Suggestion Acceptance Rate (ASAR)

**Purpose:** Measures how often you accept AI recommendations.

**Formula:**
```
ASAR = (Suggestions_Accepted / Suggestions_Made) × 100

By Category:
- ASAR_Task_Prioritization
- ASAR_Response_Drafts
- ASAR_Focus_Session_Timing
- ASAR_Break_Reminders
- ASAR_Follow_Up_Nudges
```

**Interpretation:**
| ASAR | Meaning |
|------|---------|
| 80-100% | AI well-calibrated to your style |
| 60-79% | Good alignment |
| 40-59% | AI needs adjustment |
| <40% | AI suggestions not useful (trigger skill file update) |

**Target:** 60-80% (100% may indicate over-reliance)

---

### 4.4 Self-Regulation Improvement (SRI)

**Purpose:** Measures improvement in self-managing ADHD symptoms.

**Formula:**
```
SRI = [(Emergency_Mode_Usage_Month_1 - Emergency_Mode_Usage_Current) / Emergency_Mode_Usage_Month_1 × 40] +
      [(Focus_Session_Avg_Duration_Month_1 - Focus_Session_Avg_Duration_Current) / Focus_Session_Avg_Duration_Month_1 × 30] +
      [(Stale_Items_Month_1 - Stale_Items_Current) / Stale_Items_Month_1 × 30]

Where all components are normalized to 0-100 scale
```

**Interpretation:**
| SRI Score | Meaning |
|-----------|---------|
| 70-100 | Significant improvement |
| 40-69 | Moderate improvement |
| 10-39 | Slight improvement |
| 0-9 | No improvement |
| Negative | Regression (trigger coaching intervention) |

**Target:** 40+

---

### 4.5 Impulse Control Score (ICS)

**Purpose:** Measures ability to resist distractions during focus sessions.

**Formula:**
```
ICS = (Focus_Sessions_Without_Distractions / Total_Focus_Sessions) × 100
```

**Target:** 50%+ (ADHD-realistic)

---

### 4.6 Task Estimation Accuracy (TEA)

**Purpose:** Measures how well you estimate task duration (improves planning).

**Formula:**
```
TEA = 100 - |Planned_Time - Actual_Time| / Planned_Time × 100

Capped at 0-100
```

**Example:**
```
Planned: 30 min, Actual: 45 min
TEA = 100 - |30-45|/30 × 100 = 100 - 50 = 50%
```

**Target:** 70%+

---

### 4.7 Behavior Change Velocity (BCV)

**Purpose:** Measures rate of positive behavior change over time.

**Formula:**
```
BCV = (Composite_Score_Current_Month - Composite_Score_Previous_Month) / Composite_Score_Previous_Month × 100

Where Composite_Score = Average of HFS, PRR, ASAR, SRI, ICS, TEA
```

**Target:** Positive month-over-month

---

## 5. Work-Life Balance Metrics

### 5.1 Dual-Job Balance Index (DJBI)

**Purpose:** Measures time and energy allocation between Canonical and Precision Drones.

**Formula:**
```
DJBI = 100 - |Canonical_Hours - Drone_Hours| / (Canonical_Hours + Drone_Hours) × 100

Where:
- 100 = Perfect balance
- 0 = All time on one job
```

**Target:** 60-80 (Perfect 50/50 is unrealistic; 60/40 is healthy)

---

### 5.2 Personal Time Ratio (PTR)

**Purpose:** Ensures personal/family time is protected.

**Formula:**
```
PTR = Personal_Hours / (Canonical_Hours + Drone_Hours + Personal_Hours) × 100
```

**Target:** 20-30%

---

### 5.3 Boundary Violation Count (BVC)

**Purpose:** Tracks work intruding on personal time.

**Formula:**
```
BVC = Count_of_Work_Tasks_During_Personal_Time + Count_of_Personal_Tasks_During_Work_Time

Where:
- Personal_Time = Evenings, weekends, designated family time
- Work_Time = 8 AM - 6 PM weekdays
```

**Target:** <5 per week

---

### 5.4 Context Switching Frequency (CSF)

**Purpose:** Measures how often you switch between Canonical, Drone, and Personal contexts.

**Formula:**
```
CSF = Count_of_Context_Switches_Daily

Where a switch = Moving from one job tag to another within 2 hours
```

**Interpretation:**
| CSF | Meaning |
|-----|---------|
| 0-2 | Excellent focus |
| 3-5 | Moderate switching |
| 6-10 | High switching (cognitive drain) |
| 10+ | Extreme fragmentation (trigger intervention) |

**Target:** <5 per day

---

### 5.5 Work-Life Satisfaction Score (WLSS)

**Purpose:** Self-reported satisfaction with balance.

**Formula:**
```
WLSS = Weekly_Self_Rating (1-10)

Tracked weekly, trended monthly
```

**Target:** 7+

---

## 6. Relationship Health Metrics

### 6.1 Connection Strength Score (CSS)

**Purpose:** Quantifies relationship health with each contact.

**Formula:**
```
CSS_Person = (Recency_Weight × 40) + (Frequency_Weight × 30) + (Sentiment_Weight × 30)

Where:
- Recency_Weight = 1.0 if contacted within 7 days, 0.7 within 14 days, 0.4 within 30 days, 0.1 beyond
- Frequency_Weight = Min(1.0, Contacts_Per_Month / 4)
- Sentiment_Weight = Avg_Sentiment_Score (0-1, from conversation analysis)
```

**Interpretation:**
| CSS | Relationship Status |
|-----|---------------------|
| 80-100 | Strong |
| 60-79 | Healthy |
| 40-59 | At Risk |
| 0-39 | Neglected (trigger nudge) |

---

### 6.2 Follow-Up Consistency (FUC)

**Purpose:** Measures reliability in following up with contacts.

**Formula:**
```
FUC = (Follow-Ups_Completed / Follow-Ups_Promised) × 100
```

**Target:** 80%+

---

### 6.3 Visibility Score (VS)

**Purpose:** Measures your visibility to managers and stakeholders (addresses your stated problem).

**Formula:**
```
VS = (Mattermost_Posts_Weekly × 10) + (PR_Comments_Weekly × 15) + (Manager_Briefings_Monthly × 25) + (Value_Map_Updates_Monthly × 25)

Capped at 100
```

**Target:** 60+

---

### 6.4 Outreach Effort Score (OES)

**Purpose:** Rewards effort even when there's no response.

**Formula:**
```
OES = (Outreach_Attempts × 10) + (No_Response_Logs × 5)

Where No_Response_Logs = Attempts where contact didn't respond (tracked as effort, not failure)
```

**Target:** 50+ per week

---

### 6.5 Relationship Network Health (RNH)

**Purpose:** Overall health of your professional network.

**Formula:**
```
RNH = Avg(CSS_Person) for all tracked contacts

Where:
- 80-100 = Network thriving
- 60-79 = Network healthy
- 40-59 = Network at risk
- 0-39 = Network neglected
```

**Target:** 60+

---

### 6.6 Manager Briefing Compliance (MBC)

**Purpose:** Tracks proactive manager updates (80-20 rule).

**Formula:**
```
MBC = (Briefings_Sent / Briefings_Due) × 100

Where Briefings_Due = Weekly for direct manager, Monthly for skip-level
```

**Target:** 90%+

---

## 7. System Effectiveness Metrics

### 7.1 AI Impact Score (AIS)

**Purpose:** Quantifies how much the AI is improving your productivity.

**Formula:**
```
AIS = [(Response_Time_Before - Response_Time_After) / Response_Time_Before × 30] +
      [(Backlog_Before - Backlog_After) / Backlog_Before × 30] +
      [(Task_Completion_Before - Task_Completion_After) / Task_Completion_Before × 20] +
      [(Mood_Avg_Before - Mood_Avg_After) / Mood_Avg_Before × 20]

Where "Before" = 30 days pre-Nyaga, "After" = Current 30-day average
All components normalized to 0-100
```

**Interpretation:**
| AIS | Meaning |
|-----|---------|
| 70-100 | AI highly effective |
| 40-69 | AI moderately effective |
| 10-39 | AI slightly effective |
| 0-9 | AI not effective (trigger system review) |
| Negative | AI making things worse (critical alert) |

**Target:** 50+

---

### 7.2 Feature Utilization Rate (FUR)

**Purpose:** Measures which features you actually use.

**Formula:**
```
FUR_Feature = (Feature_Uses_Weekly / Expected_Uses_Weekly) × 100

Where Expected_Uses is based on feature design (e.g., Daily Briefing = 7/week)
```

**Target:** 60%+ for core features, identify low-FUR features for removal or redesign

---

### 7.3 Notification Engagement Rate (NER)

**Purpose:** Measures which notifications you act on.

**Formula:**
```
NER = (Notifications_Actioned / Notifications_Shown) × 100

By Type:
- NER_Morning_Briefing
- NER_Follow_Up_Nudge
- NER_Focus_Reminder
- NER_Daily_Debrief
```

**Interpretation:**
| NER | Action |
|-----|--------|
| 60-100% | Keep notification type |
| 30-59% | Adjust timing or copy |
| 0-29% | Remove or fundamentally redesign |

**Target:** 50%+

---

### 7.4 Voice Input Adoption (VIA)

**Purpose:** Tracks hands-free input usage (critical for ADHD).

**Formula:**
```
VIA = (Voice_Inputs / Total_Inputs) × 100
```

**Target:** 50%+ (Voice should be primary input method)

---

### 7.5 System Self-Improvement Rate (SSIR)

**Purpose:** Measures how often skill files are updated based on your behavior.

**Formula:**
```
SSIR = Skill_File_Updates_Monthly

Where each update = Meaningful change based on behavior analysis
```

**Target:** 2-4 updates/month (Too few = stagnant, too many = unstable)

---

## 8. ADHD-Specific Metrics

### 8.1 Executive Function Debt (EFD)

**Purpose:** The core "overwhelm" metric. A negative score you want to pay down.

**Formula:**
```
EFD = (Stale_Items × 5) + (Overdue_Items × 10) + (Unanswered_Messages × 3) +
      (Missed_Follow-Ups × 8) + (Avoided_Tasks × 7)

Where:
- Stale_Items = 7+ days untouched
- Overdue_Items = Past deadline
- Unanswered_Messages = 48+ hours old
- Missed_Follow-Ups = Promised but not done
- Avoided_Tasks = Postponed 3+ times
```

**Interpretation:**
| EFD Score | State |
|-----------|-------|
| 0-50 | Manageable |
| 51-100 | Moderate debt |
| 101-200 | High debt (intervention needed) |
| 200+ | Critical overwhelm (Emergency Mode recommended) |

**Target:** <100

---

### 8.2 Overwhelm Frequency (OF)

**Purpose:** Tracks how often you hit overwhelm states.

**Formula:**
```
OF = Count_of_Emergency_Mode_Activations_Weekly

Also tracked:
- OF_Duration_Avg = Average minutes in Emergency Mode
- OF_Triggers = Most common triggers (task type, time of day, mood level)
```

**Target:** <2 per week

---

### 8.3 Stale Item Rate (SIR)

**Purpose:** Measures how many items go stale (your core problem).

**Formula:**
```
SIR = (Items_Stale_7_Days / Total_Items_Created) × 100
```

**Target:** <20%

---

### 8.4 Task Abandonment Rate (TAR)

**Purpose:** Measures started-but-not-finished tasks.

**Formula:**
```
TAR = (Tasks_Started_Not_Finished / Tasks_Started) × 100
```

**Target:** <30% (ADHD-realistic)

---

### 8.5 Hyperfocus Incidence (HI)

**Purpose:** Tracks potentially unhealthy hyperfocus episodes.

**Formula:**
```
HI = Count_of_Focus_Sessions_Over_3_Hours_Without_Break

Where sessions >3 hours without break = flagged
```

**Target:** <2 per week (Hyperfocus isn't always bad, but needs monitoring)

---

### 8.6 Decision Fatigue Index (DFI)

**Purpose:** Measures cognitive load from decision-making.

**Formula:**
```
DFI = (Decisions_Made_Daily × Avg_Decision_Time_Seconds) / 100

Where Decisions = Task prioritizations, response drafts approved, schedule changes, etc.
```

**Interpretation:**
| DFI | Cognitive Load |
|-----|----------------|
| 0-50 | Low |
| 51-100 | Moderate |
| 101-150 | High (suggest simplification) |
| 150+ | Extreme (trigger Emergency Mode suggestions) |

**Target:** <100

---

### 8.7 Motivation Decay Rate (MDR)

**Purpose:** Measures how quickly motivation drops on long tasks.

**Formula:**
```
MDR = (Initial_Energy_Rating - Energy_Rating_at_50%_Task) / Initial_Energy_Rating × 100
```

**Interpretation:**
| MDR | Meaning |
|-----|---------|
| 0-20% | Sustained motivation |
| 21-40% | Moderate decay |
| 41-60% | High decay (suggest task breaking) |
| 60%+ | Severe decay (task too large) |

**Target:** <40%

---

### 8.8 Reward Sensitivity Score (RSS)

**Purpose:** Measures how responsive you are to gamification rewards.

**Formula:**
```
RSS = (Tasks_Completed_After_Reward_Offered / Tasks_Completed_Total) × 100
```

**Interpretation:**
| RSS | Action |
|-----|--------|
| 60-100% | Rewards highly effective |
| 30-59% | Rewards moderately effective |
| 0-29% | Rewards not effective (try different incentive) |

**Target:** 50%+

---

## 9. Composite Scores

### 9.1 Overall Nyaga Health Score (ONHS)

**Purpose:** Single metric summarizing overall system effectiveness.

**Formula:**
```
ONHS = (TCR × 0.15) + (RTS × 0.10) + (BHI × 0.15) + (DMS × 0.10) +
       (SRI × 0.15) + (DJBI × 0.10) + (RNH × 0.10) + (AIS × 0.15)

All component scores normalized to 0-100
```

**Weights Rationale:**
| Component | Weight | Why |
|-----------|--------|-----|
| Task Completion Rate | 15% | Core productivity |
| Response Time Score | 10% | Visibility problem |
| Backlog Health Index | 15% | Overwhelm indicator |
| Daily Mood Score | 10% | Mental health priority |
| Self-Regulation Improvement | 15% | Behavior change is the goal |
| Dual-Job Balance | 10% | Work-life sustainability |
| Relationship Network Health | 10% | Visibility & connections |
| AI Impact Score | 15% | System value proof |

**Interpretation:**
| ONHS | Status |
|------|--------|
| 80-100 | Thriving |
| 60-79 | Healthy |
| 40-59 | Needs attention |
| 20-39 | At risk |
| 0-19 | Critical (trigger intervention) |

**Target:** 60+

---

### 9.2 Weekly Progress Score (WPS)

**Purpose:** Week-over-week progress measurement.

**Formula:**
```
WPS = (ONHS_Current_Week - ONHS_Previous_Week) + (BCV × 0.5)

Where:
- ONHS difference = -100 to +100
- BCV = Behavior Change Velocity (0-100)
```

**Target:** Positive week-over-week

---

### 9.3 Monthly Achievement Score (MAS)

**Purpose:** Monthly milestone tracking.

**Formula:**
```
MAS = (Tasks_Completed_Month / Tasks_Planned_Month × 40) +
      (Goals_Met_Month / Goals_Set_Month × 40) +
      (New_Habits_Formed × 10) +
      (EFD_Reduction_Percent × 10)

Capped at 100
```

**Target:** 60+

---

## 10. Implementation Guide

### 10.1 Database Schema for Metrics

```sql
-- Daily Metrics Table
CREATE TABLE daily_metrics (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL,
    date DATE NOT NULL,
    tcr DECIMAL(5,2),
    rts DECIMAL(5,2),
    fsq DECIMAL(5,2),
    bhi DECIMAL(5,2),
    dms DECIMAL(3,2),
    mvi DECIMAL(3,2),
    efd INTEGER,
    of_count INTEGER,
    onhs DECIMAL(5,2),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Weekly Aggregates Table
CREATE TABLE weekly_metrics (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL,
    week_start DATE NOT NULL,
    wps DECIMAL(5,2),
    avg_onhs DECIMAL(5,2),
    tv DECIMAL(5,2),
    csf_avg DECIMAL(5,2),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Monthly Aggregates Table
CREATE TABLE monthly_metrics (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL,
    month_start DATE NOT NULL,
    mas DECIMAL(5,2),
    sri DECIMAL(5,2),
    bcv DECIMAL(5,2),
    ssir INTEGER,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Metric Calculation Log (for AI audit trail)
CREATE TABLE metric_calculations (
    id UUID PRIMARY KEY,
    metric_name VARCHAR(100),
    calculation_date TIMESTAMP,
    input_data JSONB,
    result DECIMAL(5,2),
    ai_model_used VARCHAR(50),
    created_at TIMESTAMP DEFAULT NOW()
);
```

### 10.2 LLM Query Templates

**For Daily Metrics:**
```
You are calculating daily metrics for user {user_id} on {date}.

Input Data:
- Tasks completed: {tasks_completed}
- Tasks planned: {tasks_planned}
- Average response time (hours): {avg_response_time}
- Stale items: {stale_items}
- Overdue items: {overdue_items}
- Mood check-ins: {mood_checkins_array}
- Focus sessions: {focus_sessions_array}

Calculate and return JSON:
{
  "tcr": <value>,
  "rts": <value>,
  "bhi": <value>,
  "dms": <value>,
  "mvi": <value>,
  "efd": <value>,
  "onhs": <value>
}

Use the formulas defined in the Nyaga Metrics Framework.
```

**For Trend Analysis:**
```
You are analyzing metric trends for user {user_id}.

Input Data:
- Last 30 days of daily_metrics: {daily_metrics_array}
- Last 12 weeks of weekly_metrics: {weekly_metrics_array}

Identify:
1. Top 3 improving metrics
2. Top 3 declining metrics
3. Correlations between mood and productivity
4. Recommended interventions

Return JSON with findings and suggested actions.
```

### 10.3 Calculation Frequency

| Metric Category | Calculation Trigger | Storage |
|-----------------|--------------------|---------|
| Task Metrics | On task completion | Real-time + Daily aggregate |
| Mood Metrics | On mood check-in | Real-time + Daily aggregate |
| Behavior Metrics | Weekly (Sunday 11 PM) | Weekly aggregate |
| Balance Metrics | Weekly (Sunday 11 PM) | Weekly aggregate |
| Relationship Metrics | Weekly (Sunday 11 PM) | Weekly aggregate |
| System Metrics | Monthly (1st of month) | Monthly aggregate |
| ADHD Metrics | Real-time + Daily | Daily aggregate |
| Composite Scores | Daily (8 PM) + Weekly + Monthly | All three granularities |

### 10.4 Alert Thresholds

| Metric | Warning Threshold | Critical Threshold | Action |
|--------|-------------------|-------------------|--------|
| ONHS | <50 | <30 | Coaching nudge / Emergency Mode suggestion |
| EFD | >100 | >200 | Backlog clearing challenge |
| DMS | <2.5 (3-day avg) | <2.0 (3-day avg) | Wellness check-in |
| MVI | >1.5 | >2.0 | Stress management suggestions |
| BHI | <50 | <30 | Priority triage session |
| OF | >2/week | >5/week | Trigger pattern analysis |
| ASAR | <40% | <25% | Skill file update required |
| SIR | >30% | >50% | Follow-up engine intensify |
| TAR | >40% | >60% | Task breaking suggestions |
| DFI | >150 | >200 | Decision simplification |

---

## 11. Usage Examples

### Example 1: Daily Metric Calculation

**Input:**
```
Date: 2026-03-28
Tasks Completed: 8
Tasks Planned: 12
Avg Response Time: 18 hours
Stale Items: 5
Overdue Items: 2
Mood Check-ins: [3, 4, 3, 4, 3]
Focus Sessions: 3 (all completed, 1 distraction each)
```

**Calculated:**
```
TCR = 8/12 × 100 = 66.7%
RTS = 100 - (18/24 × 50) = 62.5%
BHI = 100 - [(5×2) + (2×3) + (15/50×10)] = 100 - [10+6+3] = 81%
DMS = (3+4+3+4+3)/5 = 3.4
MVI = StdDev([3,4,3,4,3]) = 0.55
EFD = (5×5) + (2×10) + (3×3) + (1×8) + (2×7) = 25+20+9+8+14 = 76
ONHS = (66.7×0.15) + (62.5×0.10) + (81×0.15) + (3.4/5×100×0.10) + ...
     = 10.0 + 6.25 + 12.15 + 6.8 + ... = ~65 (Healthy)
```

### Example 2: AI Coaching Based on Metrics

**LLM Prompt:**
```
User's ONHS dropped from 72 to 58 this week.
EFD increased from 65 to 95.
DMS average dropped from 3.8 to 2.9.
SIR increased from 15% to 35%.

Analyze the root causes and suggest 3 specific interventions.
```

**Expected Output:**
```
Analysis:
1. Stale item rate doubling suggests follow-up engine isn't catching items early enough
2. Mood decline correlates with increased EFD (overwhelm affecting emotional state)
3. Task completion likely suffering due to overwhelm cycle

Interventions:
1. Activate "Stale Item Sweep" - 30-minute session to clear all 7+ day items
2. Reduce daily task planning by 30% for next 5 days to rebuild momentum
3. Schedule 2 energy-matching sessions (drone hardware work) to boost mood
```

---

## 12. Metric Evolution & Versioning

Metrics should evolve as you learn what matters. Track metric versions:

```
metrics_v1.md (Months 1-3) - Initial 45 metrics
metrics_v2.md (Months 4-6) - Refined based on usage data
metrics_v3.md (Months 7+) - Optimized for long-term tracking
```

**Deprecation Process:**
1. Flag metrics with <10% utilization for 30 days
2. Review with monthly progress agent
3. Archive (don't delete) deprecated metrics
4. Document why metric was deprecated

---

## 13. Summary Table: All 45 Metrics

| # | Metric | Category | Formula Type | Target | Frequency |
|---|--------|----------|--------------|--------|-----------|
| 1 | Task Completion Rate | Task | Percentage | 60-80% | Daily |
| 2 | Response Time Score | Task | Score 0-100 | 70+ | Daily |
| 3 | Focus Session Quality | Task | Score 0-100 | 75%+ | Per-session |
| 4 | Backlog Health Index | Task | Score 0-100 | 60+ | Daily |
| 5 | Task Velocity | Task | Tasks/week | Stable+ | Weekly |
| 6 | Priority Alignment Score | Task | Percentage | 40-60% | Daily |
| 7 | Deadline Adherence Rate | Task | Percentage | 80%+ | Weekly |
| 8 | Task Initiation Latency | Task | Score 0-100 | 60+ | Daily |
| 9 | Daily Mood Score | Mood | 1-5 scale | 3.5+ | Daily |
| 10 | Mood Volatility Index | Mood | StdDev | <1.5 | Daily |
| 11 | Energy Pattern Score | Mood | 1-5 by time slot | Identify peaks | Weekly |
| 12 | Mood-Task Correlation | Mood | Differential | Track patterns | Weekly |
| 13 | Recovery Rate | Mood | Hours | <24 | Per-episode |
| 14 | Emotional Load Index | Mood | Cumulative score | <50/day | Daily |
| 15 | Habit Formation Score | Behavior | Percentage | 70%+ | Weekly |
| 16 | Procrastination Reduction Rate | Behavior | Percentage change | Positive | Monthly |
| 17 | AI Suggestion Acceptance Rate | Behavior | Percentage | 60-80% | Weekly |
| 18 | Self-Regulation Improvement | Behavior | Score 0-100 | 40+ | Monthly |
| 19 | Impulse Control Score | Behavior | Percentage | 50%+ | Weekly |
| 20 | Task Estimation Accuracy | Behavior | Percentage | 70%+ | Per-task |
| 21 | Behavior Change Velocity | Behavior | Percentage change | Positive | Monthly |
| 22 | Dual-Job Balance Index | Balance | Score 0-100 | 60-80 | Weekly |
| 23 | Personal Time Ratio | Balance | Percentage | 20-30% | Weekly |
| 24 | Boundary Violation Count | Balance | Count | <5/week | Weekly |
| 25 | Context Switching Frequency | Balance | Count/day | <5 | Daily |
| 26 | Work-Life Satisfaction Score | Balance | 1-10 | 7+ | Weekly |
| 27 | Connection Strength Score | Relationship | Score 0-100 | 60+ | Per-contact |
| 28 | Follow-Up Consistency | Relationship | Percentage | 80%+ | Weekly |
| 29 | Visibility Score | Relationship | Score 0-100 | 60+ | Weekly |
| 30 | Outreach Effort Score | Relationship | Score | 50+/week | Weekly |
| 31 | Relationship Network Health | Relationship | Score 0-100 | 60+ | Monthly |
| 32 | Manager Briefing Compliance | Relationship | Percentage | 90%+ | Weekly |
| 33 | AI Impact Score | System | Score 0-100 | 50+ | Monthly |
| 34 | Feature Utilization Rate | System | Percentage | 60%+ | Weekly |
| 35 | Notification Engagement Rate | System | Percentage | 50%+ | Weekly |
| 36 | Voice Input Adoption | System | Percentage | 50%+ | Weekly |
| 37 | System Self-Improvement Rate | System | Count/month | 2-4 | Monthly |
| 38 | Executive Function Debt | ADHD | Cumulative score | <100 | Daily |
| 39 | Overwhelm Frequency | ADHD | Count/week | <2 | Weekly |
| 40 | Stale Item Rate | ADHD | Percentage | <20% | Weekly |
| 41 | Task Abandonment Rate | ADHD | Percentage | <30% | Weekly |
| 42 | Hyperfocus Incidence | ADHD | Count/week | <2 | Weekly |
| 43 | Decision Fatigue Index | ADHD | Score | <100 | Daily |
| 44 | Motivation Decay Rate | ADHD | Percentage | <40% | Per-task |
| 45 | Reward Sensitivity Score | ADHD | Percentage | 50%+ | Weekly |

---

