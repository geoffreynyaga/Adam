import type {
  Achievement,
  ChatMessageType,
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

// ─── Chat ─────────────────────────────────────────────────────────────────────

export const DUMMY_CHAT_MESSAGES: ChatMessageType[] = [
  {
    id: 'm1',
    role: 'user',
    content: 'Remind me to follow up with Sam about the airspace corridor approval tomorrow at 10am.',
    timestamp: '2026-04-01T08:32:00Z',
  },
  {
    id: 'm2',
    role: 'ai',
    content: "Got it. I've created a follow-up task for you.",
    timestamp: '2026-04-01T08:32:05Z',
    actionCard: {
      type: 'task_created',
      task: {
        id: 't_new',
        title: 'Follow up with Sam — airspace corridor',
        priority: 3,
        jobContext: 'precision_drones',
        deadline: '2026-04-02',
        tags: ['follow-up', 'call'],
        villainLevel: 'normal',
        estimatedMinutes: 15,
        status: 'active',
        progress: 0,
        createdAt: '2026-04-01T08:32:05Z',
      },
    },
  },
  {
    id: 'm3',
    role: 'user',
    content: 'What should I focus on this morning?',
    timestamp: '2026-04-01T08:35:00Z',
  },
  {
    id: 'm4',
    role: 'ai',
    content: "The security audit is your boss task and it's 5 days overdue — that's the priority. You have standup at 9, so you've got 45 minutes. Hit the database access controls review first.",
    timestamp: '2026-04-01T08:35:08Z',
  },
  {
    id: 'm5',
    role: 'user',
    content: 'Draft a quick update to Morgan about the PR review status.',
    timestamp: '2026-04-01T08:40:00Z',
  },
  {
    id: 'm6',
    role: 'ai',
    content: "Here's a draft for you:",
    timestamp: '2026-04-01T08:40:06Z',
    actionCard: {
      type: 'draft_message',
      draftText: "Hey Morgan, just a quick note. I've picked up the PR review and will have feedback to you by end of day Thursday. Let me know if anything's time-sensitive.",
    },
  },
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
    { type: 'phone_call', count: 1 },
  ],
  xpEarned: 20,
  damageDealt: 60,
  status: 'completed',
};

// ─── AI suggestion ────────────────────────────────────────────────────────────

export const DUMMY_AI_SUGGESTION = {
  message: "The security audit has been overdue for 5 days and it's blocking the team. Your energy peaks before lunch — 90 minutes on the database controls review would close the biggest gap.",
  taskTitle: "Q1 infrastructure security audit",
  urgency: 'critical' as const,
};
