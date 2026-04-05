import type {
  Achievement,
  CalendarEvent,
  ChatMessageType,
  Contact,
  DualJobRow,
  FocusSession,
  Integration,
  JobContextSetting,
  MoodEntry,
  Note,
  StaleItem,
  SubTask,
  Task,
  TaskSource,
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

// ─── Tasks ────────────────────────────────────────────────────────────────────
// Deadlines calibrated to 2026-04-02 (today) to exercise all urgency levels:
// critical  = past >3d  → e.g. 2026-03-28
// overdue   = past 1-3d → e.g. 2026-03-31
// due-today = 2026-04-02
// urgent    = 2026-04-03
// soon      = 2026-04-06

export const DUMMY_TASKS: Task[] = [
  // CRITICAL — boss task, 5 days overdue
  {
    id: 't1',
    title: 'Q1 infrastructure security audit',
    priority: 5,
    jobContext: 'canonical',
    source: 'github' as TaskSource,
    deadline: '2026-03-28T17:00:00Z',
    tags: ['security', 'backend'],
    villainLevel: 'boss',
    estimatedMinutes: 240,
    status: 'active',
    progress: 40,
    createdAt: '2026-03-20T08:00:00Z',
    subtasks: [
      { id: 'st1a', title: 'Audit API authentication endpoints', estimatedMinutes: 60, deadline: '2026-03-28T12:00:00Z', status: 'completed' },
      { id: 'st1b', title: 'Review database access controls', estimatedMinutes: 90, deadline: '2026-03-28T15:00:00Z', status: 'active' },
      { id: 'st1c', title: 'Write findings report', estimatedMinutes: 90, deadline: '2026-03-28T17:00:00Z', status: 'active' },
    ],
    currentSubtaskId: 'st1b',
  },
  // OVERDUE — 2 days overdue
  {
    id: 't2',
    title: 'Submit Q2 budget forecast',
    priority: 4,
    jobContext: 'precision_drones',
    source: 'manual' as TaskSource,
    deadline: '2026-03-31T18:00:00Z',
    tags: ['finance', 'ops'],
    villainLevel: 'normal',
    estimatedMinutes: 90,
    status: 'active',
    progress: 25,
    createdAt: '2026-03-25T09:00:00Z',
    subtasks: [
      { id: 'st2a', title: 'Gather Q1 actuals from accounting', estimatedMinutes: 30, status: 'completed' },
      { id: 'st2b', title: 'Project Q2 operational costs', estimatedMinutes: 45, deadline: '2026-03-31T16:00:00Z', status: 'active' },
      { id: 'st2c', title: 'Submit to board portal', estimatedMinutes: 15, deadline: '2026-03-31T18:00:00Z', status: 'active' },
    ],
    currentSubtaskId: 'st2b',
  },
  // DUE TODAY
  {
    id: 't3',
    title: 'Code review: auth middleware PR',
    priority: 4,
    jobContext: 'canonical',
    source: 'github' as TaskSource,
    deadline: '2026-04-02T18:00:00Z',
    tags: ['PR', 'review'],
    villainLevel: 'normal',
    estimatedMinutes: 45,
    status: 'active',
    progress: 0,
    createdAt: '2026-04-01T09:00:00Z',
  },
  // URGENT — tomorrow
  {
    id: 't4',
    title: 'Send Q2 partnership proposal',
    priority: 4,
    jobContext: 'precision_drones',
    source: 'gmail' as TaskSource,
    deadline: '2026-04-03T12:00:00Z',
    tags: ['email', 'partnership'],
    villainLevel: 'normal',
    estimatedMinutes: 60,
    status: 'active',
    progress: 20,
    createdAt: '2026-03-29T10:00:00Z',
  },
  // SOON — 4 days
  {
    id: 't5',
    title: 'Draft regulatory compliance memo',
    priority: 3,
    jobContext: 'precision_drones',
    source: 'manual' as TaskSource,
    deadline: '2026-04-06T17:00:00Z',
    tags: ['memo', 'compliance'],
    villainLevel: 'normal',
    estimatedMinutes: 120,
    status: 'active',
    progress: 10,
    createdAt: '2026-03-30T11:00:00Z',
    subtasks: [
      { id: 'st5a', title: 'Review existing regulations doc', estimatedMinutes: 30, status: 'active' },
      { id: 'st5b', title: 'Draft memo sections 1–3', estimatedMinutes: 60, deadline: '2026-04-05T12:00:00Z', status: 'active' },
      { id: 'st5c', title: 'Legal sign-off and submit', estimatedMinutes: 30, deadline: '2026-04-06T17:00:00Z', status: 'active' },
    ],
    currentSubtaskId: 'st5a',
  },
  // NORMAL
  {
    id: 't6',
    title: 'Write weekly manager briefing',
    priority: 3,
    jobContext: 'canonical',
    source: 'mattermost' as TaskSource,
    deadline: '2026-04-09T09:00:00Z',
    tags: ['email', 'update'],
    villainLevel: 'normal',
    estimatedMinutes: 30,
    status: 'active',
    progress: 0,
    createdAt: '2026-04-01T07:00:00Z',
  },
  // NORMAL — next week
  {
    id: 't7',
    title: 'Review open pull requests backlog',
    priority: 2,
    jobContext: 'canonical',
    source: 'github' as TaskSource,
    deadline: '2026-04-10T17:00:00Z',
    tags: ['review', 'docs'],
    villainLevel: 'normal',
    estimatedMinutes: 30,
    status: 'active',
    progress: 0,
    createdAt: '2026-04-02T08:00:00Z',
  },
  // STALE items
  {
    id: 't9',
    title: 'Call family — overdue catch-up',
    priority: 3,
    jobContext: 'personal',
    tags: ['family', 'call'],
    villainLevel: 'normal',
    estimatedMinutes: 20,
    status: 'stale',
    progress: 0,
    createdAt: '2026-03-25T08:00:00Z',
  },
  {
    id: 't10',
    title: 'Close stale issue on documentation repo',
    priority: 2,
    jobContext: 'canonical',
    tags: ['issue', 'docs'],
    villainLevel: 'normal',
    estimatedMinutes: 15,
    status: 'stale',
    progress: 0,
    createdAt: '2026-03-24T09:00:00Z',
  },
  {
    id: 't11',
    title: 'Approve operational survey flight plan',
    priority: 5,
    jobContext: 'precision_drones',
    tags: ['approval', 'operations'],
    villainLevel: 'normal',
    estimatedMinutes: 30,
    status: 'stale',
    progress: 0,
    createdAt: '2026-03-26T10:00:00Z',
  },
  // COMPLETED
  {
    id: 't12',
    title: 'Update sprint planning board for Q1 docs',
    priority: 2,
    jobContext: 'canonical',
    tags: ['planning'],
    villainLevel: 'normal',
    estimatedMinutes: 20,
    status: 'completed',
    progress: 100,
    createdAt: '2026-03-28T08:00:00Z',
    completedAt: '2026-03-31T14:00:00Z',
    actualMinutes: 18,
  },
];

export const DUMMY_NOW_TASK: Task = DUMMY_TASKS[0];
export const DUMMY_TOP3: Task[] = DUMMY_TASKS.slice(1, 5);
export const DUMMY_UP_NEXT: Task[] = DUMMY_TASKS.filter(t => t.status === 'active').slice(1, 7);
export const DUMMY_ACTIVE_TASKS: Task[] = DUMMY_TASKS.filter(t => t.status === 'active');

export const DUMMY_STALE_ITEMS: StaleItem[] = [
  { taskId: 't9',  title: 'Call family — overdue catch-up', daysSinceTouch: 7, jobContext: 'personal' },
  { taskId: 't10', title: 'Close stale issue on documentation repo', daysSinceTouch: 8, jobContext: 'canonical' },
  { taskId: 't11', title: 'Approve operational survey flight plan', daysSinceTouch: 6, jobContext: 'precision_drones' },
];

// ─── Contacts ─────────────────────────────────────────────────────────────────

export const DUMMY_CONTACTS: Contact[] = [
  {
    id: 'c1',
    name: 'Jordan Kim',
    initials: 'JK',
    org: 'Skyline Ops',
    jobContext: 'precision_drones',
    relationshipScore: 82,
    relationshipStrength: 'green',
    lastContactDate: '2026-03-29',
    hasOverdueFollowUp: false,
    preferredChannels: ['email', 'meet'],
    interactionTimeline: [
      { id: 'i1', date: '2026-03-29', type: 'meeting', note: 'Reviewed Q2 operations plan.' },
      { id: 'i2', date: '2026-03-20', type: 'email', note: 'Sent partnership proposal draft.' },
    ],
    effortLog: [],
    mapX: 70,
    mapY: 25,
  },
  {
    id: 'c2',
    name: 'Morgan Liu',
    initials: 'ML',
    org: 'Acme Tech',
    jobContext: 'canonical',
    relationshipScore: 71,
    relationshipStrength: 'green',
    lastContactDate: '2026-03-27',
    hasOverdueFollowUp: false,
    preferredChannels: ['mattermost', 'email'],
    interactionTimeline: [
      { id: 'i3', date: '2026-03-27', type: 'message', note: 'Slack thread on documentation PR.' },
    ],
    effortLog: [],
    mapX: 78,
    mapY: 55,
  },
  {
    id: 'c3',
    name: 'Sam Torres',
    initials: 'ST',
    org: 'BridgeCo',
    jobContext: 'precision_drones',
    relationshipScore: 58,
    relationshipStrength: 'amber',
    lastContactDate: '2026-03-18',
    hasOverdueFollowUp: true,
    followUpDueDate: '2026-03-25',
    preferredChannels: ['call', 'whatsapp'],
    interactionTimeline: [
      { id: 'i4', date: '2026-03-18', type: 'call', note: 'Discussed airspace corridor approval.' },
      { id: 'i5', date: '2026-03-10', type: 'email', note: 'Sent intro deck.' },
    ],
    effortLog: [
      { id: 'e1', date: '2026-03-22', description: 'Called — no answer. Left voicemail.', responded: false },
    ],
    mapX: 30,
    mapY: 72,
  },
  {
    id: 'c4',
    name: 'Riley Osei',
    initials: 'RO',
    org: 'Acme Tech',
    jobContext: 'canonical',
    relationshipScore: 45,
    relationshipStrength: 'red',
    lastContactDate: '2026-03-05',
    hasOverdueFollowUp: true,
    followUpDueDate: '2026-03-20',
    preferredChannels: ['mattermost'],
    interactionTimeline: [
      { id: 'i6', date: '2026-03-05', type: 'message', note: 'PR review requested.' },
    ],
    effortLog: [],
    mapX: 20,
    mapY: 38,
  },
  {
    id: 'c5',
    name: 'Casey Park',
    initials: 'CP',
    org: 'Personal',
    jobContext: 'personal',
    relationshipScore: 90,
    relationshipStrength: 'green',
    lastContactDate: '2026-03-31',
    hasOverdueFollowUp: false,
    preferredChannels: ['whatsapp', 'call'],
    interactionTimeline: [
      { id: 'i7', date: '2026-03-31', type: 'call', note: 'Weekend catch-up.' },
    ],
    effortLog: [],
    mapX: 55,
    mapY: 78,
  },
  {
    id: 'c6',
    name: 'Dana Okafor',
    initials: 'DO',
    org: 'Summit Partners',
    jobContext: 'precision_drones',
    relationshipScore: 35,
    relationshipStrength: 'red',
    lastContactDate: '2026-02-20',
    hasOverdueFollowUp: true,
    followUpDueDate: '2026-03-01',
    preferredChannels: ['email', 'sms'],
    interactionTimeline: [
      { id: 'i8', date: '2026-02-20', type: 'email', note: 'Initial intro.' },
    ],
    effortLog: [
      { id: 'e2', date: '2026-03-01', description: 'Sent follow-up email — no reply.', responded: false },
      { id: 'e3', date: '2026-03-10', description: 'LinkedIn message sent.', responded: false },
    ],
    mapX: 44,
    mapY: 20,
  },
];

export const DUMMY_PEOPLE_TO_PING: Contact[] = DUMMY_CONTACTS.filter(c => c.hasOverdueFollowUp);

// ─── Calendar ─────────────────────────────────────────────────────────────────

export const DUMMY_CALENDAR_EVENTS: CalendarEvent[] = [
  { id: 'ev1', title: 'Team standup', startTime: '09:00', endTime: '09:30', jobContext: 'canonical' },
  { id: 'ev2', title: 'Partner sync call', startTime: '11:00', endTime: '12:00', jobContext: 'precision_drones' },
  { id: 'ev3', title: 'Lunch', startTime: '13:00', endTime: '14:00', jobContext: 'personal' },
  { id: 'ev4', title: 'Sprint retrospective', startTime: '15:30', endTime: '16:00', jobContext: 'canonical' },
];

// ─── Metrics ──────────────────────────────────────────────────────────────────

export const DUMMY_WEEKLY_METRICS: WeeklyMetrics = {
  tasksDefeated: 14,
  focusHours: 6.5,
  efDebtScore: 42,
};

export const DUMMY_DUAL_JOB_ROWS: DualJobRow[] = [
  { metric: 'Tasks completed', canonical: 8, precisionDrones: 4, personal: 2 },
  { metric: 'Completion rate', canonical: '73%', precisionDrones: '80%', personal: '67%' },
  { metric: 'Focus hours', canonical: '4.5h', precisionDrones: '1.5h', personal: '0.5h' },
  { metric: 'Backlog size', canonical: 12, precisionDrones: 7, personal: 4 },
];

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

// ─── Notes ────────────────────────────────────────────────────────────────────

export const DUMMY_NOTES: Note[] = [
  {
    id: 'n1',
    title: 'Q2 partnership strategy',
    preview: 'Key targets for the second quarter: corridor expansion, MOU timelines, new pipeline contacts...',
    content: '# Q2 Partnership Strategy\n\nKey targets for the second quarter...',
    tab: 'drones',
    tags: ['strategy', 'Q2'],
    createdAt: '2026-03-28T09:00:00Z',
    updatedAt: '2026-03-31T14:30:00Z',
    wordCount: 412,
  },
  {
    id: 'n2',
    title: 'Documentation sprint notes',
    preview: 'Things to cover in the next docs sprint: VM networking improvements, CLI flags, edge cases...',
    content: '# Docs Sprint\n\nThings to cover...',
    tab: 'canonical',
    tags: ['docs', 'planning'],
    createdAt: '2026-03-27T11:00:00Z',
    updatedAt: '2026-03-30T16:00:00Z',
    wordCount: 287,
  },
  {
    id: 'n3',
    title: 'Weekly reflection — March 28',
    preview: 'What went well: shipped the auth middleware refactor. What slipped: the compliance memo...',
    content: '# Weekly Reflection\n\nWhat went well...',
    tab: 'personal',
    tags: ['reflection', 'weekly'],
    createdAt: '2026-03-28T20:00:00Z',
    updatedAt: '2026-03-28T20:45:00Z',
    wordCount: 195,
  },
  {
    id: 'n4',
    title: 'Sam Torres — context',
    preview: 'Met at industry summit. Interested in airspace partnerships. Strong technical background...',
    content: '# Sam Torres\n\nMet at industry summit...',
    tab: 'people',
    tags: ['contact', 'partnership'],
    createdAt: '2026-03-15T10:00:00Z',
    updatedAt: '2026-03-18T08:30:00Z',
    wordCount: 134,
  },
  {
    id: 'n5',
    title: 'ADHD coping strategies that work',
    preview: 'Time-boxing with hard stops works better than open-ended sessions. Body doubling on video calls...',
    content: '# ADHD Strategies\n\nTime-boxing with hard stops...',
    tab: 'learning',
    tags: ['ADHD', 'systems'],
    createdAt: '2026-03-10T19:00:00Z',
    updatedAt: '2026-03-25T21:00:00Z',
    wordCount: 503,
  },
  {
    id: 'n6',
    title: 'Regulatory compliance checklist',
    preview: 'Documents required for approval: Flight manual, insurance certificate, operator licence...',
    content: '# Compliance Checklist\n\nDocuments required...',
    tab: 'drones',
    tags: ['compliance', 'operations'],
    createdAt: '2026-03-22T14:00:00Z',
    updatedAt: '2026-03-29T09:00:00Z',
    wordCount: 318,
  },
];

// ─── Focus session ────────────────────────────────────────────────────────────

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

// ─── Mood ─────────────────────────────────────────────────────────────────────

export const DUMMY_MOOD_ENTRIES: MoodEntry[] = [
  {
    id: 'm1',
    score: 2,
    note: 'Heavy start. Needed smaller tasks before meetings.',
    factors: ['lack_of_sleep', 'anxious'],
    loggedAt: '2026-04-02T07:20:00Z',
    mode: 'now',
    periodLabel: 'Early morning',
  },
  {
    id: 'm2',
    score: 4,
    note: 'Clearer after the standup and a short walk.',
    factors: ['grounded', 'clear'],
    loggedAt: '2026-04-01T11:45:00Z',
    mode: 'range',
    periodLabel: '10:00–12:00',
    startHour: '10:00',
    endHour: '12:00',
  },
  {
    id: 'm3',
    score: 3,
    note: 'Normal energy. Good enough for admin and replies.',
    factors: ['restless'],
    loggedAt: '2026-03-31T15:10:00Z',
    mode: 'now',
    periodLabel: 'Afternoon',
  },
  {
    id: 'm4',
    score: 5,
    note: 'Deep focus window. Hard problems felt lighter.',
    factors: ['grounded', 'clear'],
    loggedAt: '2026-03-30T09:00:00Z',
    mode: 'range',
    periodLabel: '08:00–10:00',
    startHour: '08:00',
    endHour: '10:00',
  },
  {
    id: 'm5',
    score: 1,
    note: 'Too many tabs open mentally. Needed to reduce the day.',
    factors: ['burnout', 'overstimulated', 'imbalance'],
    loggedAt: '2026-03-29T20:30:00Z',
    mode: 'now',
    periodLabel: 'Evening',
  },
];

// ─── AI suggestion ────────────────────────────────────────────────────────────

export const DUMMY_AI_SUGGESTION = {
  message: "The security audit has been overdue for 5 days and it's blocking the team. Your energy peaks before lunch — 90 minutes on the database controls review would close the biggest gap.",
  taskTitle: "Q1 infrastructure security audit",
  urgency: 'critical' as const,
};

// ─── Settings ─────────────────────────────────────────────────────────────────

export const DUMMY_JOB_CONTEXTS: JobContextSetting[] = [
  { id: 1, name: 'Job A', slug: 'canonical', colorHex: '#0EA5E9' },
  { id: 2, name: 'Job B', slug: 'precision_drones', colorHex: '#10B981' },
  { id: 3, name: 'Personal', slug: 'personal', colorHex: '#8B5CF6' },
];

export const DUMMY_INTEGRATIONS: Integration[] = [
  { name: 'GitHub', status: 'connected', lastSyncAt: '2026-04-01T06:00:00Z' },
  { name: 'Issue tracker', status: 'disconnected' },
  { name: 'Calendar', status: 'connected', lastSyncAt: '2026-04-01T07:30:00Z' },
];
