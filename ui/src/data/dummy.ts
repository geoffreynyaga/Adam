import type {
  Achievement,
  FocusSession,
  UserProfile,
  WeeklyMetrics,
} from '../types';

// ─── User ─────────────────────────────────────────────────────────────────────

export const DUMMY_USER: UserProfile = {
  id: '1',
  name: 'Alex Rivera',
  firstName: 'Alex',
  initials: 'AR',
  level: 7,
  xp: 3240,
  xpToNextLevel: 4000,
  currentStreak: 5,
  longestStreak: 14,
  efDebtScore: 42,
};

// ─── Metrics ──────────────────────────────────────────────────────────────────

export const DUMMY_WEEKLY_METRICS: WeeklyMetrics = {
  tasksDefeated: 14,
  focusHours: 6.5,
  efDebtScore: 42,
};

export const DUMMY_ACHIEVEMENTS: Achievement[] = [
  { id: 'a1', label: 'First Villain Defeated', description: 'Completed your first task.', icon: '⚔️', status: 'earned', earnedAt: '2026-03-01' },
  { id: 'a2', label: '7-Day Consistency', description: 'Active for 7 days in a row.', icon: '🔥', status: 'earned', earnedAt: '2026-03-15' },
  { id: 'a3', label: 'Boss Slayer', description: 'Defeated a boss task.', icon: '💀', status: 'earned', earnedAt: '2026-03-20' },
  { id: 'a4', label: 'Zero Debt Week', description: 'EF Debt under 20 for a full week.', icon: '🧘', status: 'earned', earnedAt: '2026-03-22' },
  { id: 'a5', label: 'Follow-Up Champion', description: '80%+ follow-up rate for a month.', icon: '📞', status: 'locked' },
  { id: 'a6', label: 'Deep Focus', description: 'Completed a 90-minute session.', icon: '🎯', status: 'locked' },
  { id: 'a7', label: 'Stale Slayer', description: 'Cleared 10 stale items in one week.', icon: '🧹', status: 'locked' },
  { id: 'a8', label: 'Relationship Builder', description: 'All contacts at green strength.', icon: '🤝', status: 'locked' },
];

// ─── Focus session ────────────────────────────────────────────────────────────
// Temporary placeholder until Focus/SessionComplete is wired to the real API in Slice 4.

export const DUMMY_FOCUS_SESSION: FocusSession = {
  id: 'fs1',
  taskId: 't2',
  plannedMinutes: 25,
  actualMinutes: 25,
  distractions: [
    { type: 'social_media', count: 1 },
    { type: 'phone', count: 1 },
  ],
  xpEarned: 20,
  damageDealt: 60,
  status: 'completed',
};
