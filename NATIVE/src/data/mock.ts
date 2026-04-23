// ─── Finance ────────────────────────────────────────────────────────────────

export type TransactionType = 'income' | 'expense';
export type TransactionCategory =
  | 'Housing'
  | 'Food'
  | 'Transport'
  | 'Health'
  | 'Entertainment'
  | 'Utilities'
  | 'Salary'
  | 'Freelance'
  | 'Savings'
  | 'Shopping';

export interface Transaction {
  id: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: TransactionCategory;
  note?: string;
  date: string;
  icon: string;
}

export interface EnvelopeCategory {
  id: string;
  name: TransactionCategory;
  budgeted: number;
  spent: number;
  color: string;
  icon: string;
  underPressure?: boolean;
}

export const TRANSACTIONS: Transaction[] = [
  {
    id: 't1',
    title: 'Rent — May',
    amount: 1850,
    type: 'expense',
    category: 'Housing',
    note: 'Monthly rent',
    date: '2026-04-22',
    icon: '🏠',
  },
  {
    id: 't2',
    title: 'Freelance Project',
    amount: 3200,
    type: 'income',
    category: 'Freelance',
    note: 'Startup branding work',
    date: '2026-04-21',
    icon: '💼',
  },
  {
    id: 't3',
    title: 'Grocery Run',
    amount: 94.5,
    type: 'expense',
    category: 'Food',
    note: 'Whole Foods',
    date: '2026-04-20',
    icon: '🛒',
  },
  {
    id: 't4',
    title: 'Monthly Salary',
    amount: 5500,
    type: 'income',
    category: 'Salary',
    date: '2026-04-18',
    icon: '💰',
  },
  {
    id: 't5',
    title: 'Spotify',
    amount: 11.99,
    type: 'expense',
    category: 'Entertainment',
    date: '2026-04-17',
    icon: '🎵',
  },
  {
    id: 't6',
    title: 'Electric Bill',
    amount: 76.0,
    type: 'expense',
    category: 'Utilities',
    date: '2026-04-16',
    icon: '⚡',
  },
  {
    id: 't7',
    title: 'Lunch — Meeting',
    amount: 42.0,
    type: 'expense',
    category: 'Food',
    note: 'Client lunch',
    date: '2026-04-15',
    icon: '🍽️',
  },
  {
    id: 't8',
    title: 'Metro Card',
    amount: 33.0,
    type: 'expense',
    category: 'Transport',
    date: '2026-04-14',
    icon: '🚇',
  },
];

export const ENVELOPE_CATEGORIES: EnvelopeCategory[] = [
  {
    id: 'e1',
    name: 'Housing',
    budgeted: 2000,
    spent: 1850,
    color: '#F97316',
    icon: '🏠',
  },
  {
    id: 'e2',
    name: 'Food',
    budgeted: 400,
    spent: 136.5,
    color: '#16A34A',
    icon: '🛒',
  },
  {
    id: 'e3',
    name: 'Transport',
    budgeted: 150,
    spent: 33,
    color: '#2563EB',
    icon: '🚇',
  },
  {
    id: 'e4',
    name: 'Utilities',
    budgeted: 200,
    spent: 76,
    color: '#D97706',
    icon: '⚡',
  },
  {
    id: 'e5',
    name: 'Entertainment',
    budgeted: 100,
    spent: 11.99,
    color: '#DC2626',
    icon: '🎵',
    underPressure: false,
  },
  {
    id: 'e6',
    name: 'Health',
    budgeted: 200,
    spent: 180,
    color: '#7C3AED',
    icon: '❤️',
    underPressure: true,
  },
];

export const FINANCE_SUMMARY = {
  balance: 14280,
  runway: 4.8,
  runwayUnit: 'months',
  monthlyBurn: 2970,
  monthlyIncome: 8700,
  savingsRate: 0.34,
};

// ─── Tasks ───────────────────────────────────────────────────────────────────

export type TaskPriority = 'high' | 'medium' | 'low';
export type TaskStatus = 'todo' | 'in_progress' | 'completed' | 'stale';

export interface Task {
  id: string;
  title: string;
  description?: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string;
  tags: string[];
  estimatedMinutes: number;
  progress: number;
  isBossTask?: boolean;
}

export const TASKS: Task[] = [
  {
    id: 'task1',
    title: 'Submit Q2 financial report',
    description: 'Compile all receipts, categorize expenses, export summary.',
    priority: 'high',
    status: 'in_progress',
    dueDate: '2026-04-23',
    tags: ['Finance', 'Deadline'],
    estimatedMinutes: 90,
    progress: 0.45,
    isBossTask: true,
  },
  {
    id: 'task2',
    title: 'Send contract to new client',
    priority: 'high',
    status: 'todo',
    dueDate: '2026-04-23',
    tags: ['Client', 'Legal'],
    estimatedMinutes: 20,
    progress: 0,
  },
  {
    id: 'task3',
    title: 'Review insurance renewal',
    priority: 'medium',
    status: 'todo',
    dueDate: '2026-04-24',
    tags: ['Admin'],
    estimatedMinutes: 30,
    progress: 0,
  },
  {
    id: 'task4',
    title: 'Weekly team standup notes',
    priority: 'low',
    status: 'todo',
    dueDate: '2026-04-24',
    tags: ['Team'],
    estimatedMinutes: 15,
    progress: 0,
  },
  {
    id: 'task5',
    title: 'Set up new laptop',
    priority: 'medium',
    status: 'todo',
    dueDate: '2026-04-25',
    tags: ['Setup'],
    estimatedMinutes: 120,
    progress: 0,
  },
  {
    id: 'task6',
    title: 'Update pricing page',
    priority: 'medium',
    status: 'todo',
    dueDate: '2026-04-28',
    tags: ['Product', 'Marketing'],
    estimatedMinutes: 45,
    progress: 0,
  },
  {
    id: 'task7',
    title: 'Back up project files',
    priority: 'low',
    status: 'stale',
    dueDate: '2026-04-10',
    tags: ['Admin'],
    estimatedMinutes: 25,
    progress: 0,
  },
  {
    id: 'task8',
    title: 'Schedule dentist appointment',
    priority: 'low',
    status: 'stale',
    dueDate: '2026-04-05',
    tags: ['Personal', 'Health'],
    estimatedMinutes: 10,
    progress: 0,
  },
  {
    id: 'task9',
    title: 'Archive old invoices',
    priority: 'low',
    status: 'completed',
    dueDate: '2026-04-20',
    tags: ['Finance'],
    estimatedMinutes: 20,
    progress: 1,
  },
  {
    id: 'task10',
    title: 'Update bio on website',
    priority: 'low',
    status: 'completed',
    dueDate: '2026-04-19',
    tags: ['Marketing'],
    estimatedMinutes: 15,
    progress: 1,
  },
];

// ─── Calendar Events ──────────────────────────────────────────────────────────

export interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  type: 'meeting' | 'personal' | 'deadline' | 'reminder' | 'block';
  color: string;
  location?: string;
  note?: string;
}

export const CALENDAR_EVENTS: CalendarEvent[] = [
  {
    id: 'ev1',
    title: 'Morning Focus Block',
    date: '2026-04-23',
    startTime: '09:00',
    endTime: '11:00',
    type: 'block',
    color: '#F97316',
    note: 'Deep work on Q2 report',
  },
  {
    id: 'ev2',
    title: 'Team Standup',
    date: '2026-04-23',
    startTime: '11:30',
    endTime: '12:00',
    type: 'meeting',
    color: '#2563EB',
    location: 'Zoom',
  },
  {
    id: 'ev3',
    title: 'Client Strategy Call',
    date: '2026-04-23',
    startTime: '14:00',
    endTime: '15:00',
    type: 'meeting',
    color: '#16A34A',
    location: 'Google Meet',
    note: 'Prepare deck beforehand',
  },
  {
    id: 'ev4',
    title: 'Gym',
    date: '2026-04-23',
    startTime: '17:30',
    endTime: '18:30',
    type: 'personal',
    color: '#D97706',
  },
  {
    id: 'ev5',
    title: 'Q2 Report Deadline',
    date: '2026-04-23',
    startTime: '18:00',
    endTime: '18:00',
    type: 'deadline',
    color: '#DC2626',
  },
  {
    id: 'ev6',
    title: 'Coffee with Alex',
    date: '2026-04-24',
    startTime: '10:00',
    endTime: '11:00',
    type: 'personal',
    color: '#F97316',
    location: 'Blue Bottle Coffee',
  },
  {
    id: 'ev7',
    title: 'Product Review',
    date: '2026-04-24',
    startTime: '15:00',
    endTime: '16:30',
    type: 'meeting',
    color: '#2563EB',
    location: 'Zoom',
  },
  {
    id: 'ev8',
    title: 'Weekly Review',
    date: '2026-04-25',
    startTime: '09:00',
    endTime: '10:00',
    type: 'block',
    color: '#F97316',
    note: 'Reflect, reset, plan ahead',
  },
  {
    id: 'ev9',
    title: 'Dentist',
    date: '2026-04-26',
    startTime: '11:00',
    endTime: '12:00',
    type: 'personal',
    color: '#16A34A',
    location: 'Dr. Chen Office',
  },
];

// ─── Notifications ────────────────────────────────────────────────────────────

export type NotificationType =
  | 'morning_briefing'
  | 'focus_nudge'
  | 'finance_reminder'
  | 'meeting_reminder'
  | 'stale_task'
  | 'evening_review'
  | 'milestone';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  time: string;
  isRead: boolean;
  isToday: boolean;
  icon: string;
}

export const NOTIFICATIONS: AppNotification[] = [
  {
    id: 'n1',
    type: 'morning_briefing',
    title: 'Good morning, Jordan',
    body: 'You have 3 tasks today and 2 meetings. Your strongest focus window is 9–11am.',
    time: '07:30',
    isRead: false,
    isToday: true,
    icon: '☀️',
  },
  {
    id: 'n2',
    type: 'focus_nudge',
    title: 'Time to tackle the boss',
    body: 'The Q2 report is waiting. You have 90 minutes before your next meeting — a perfect window.',
    time: '09:05',
    isRead: false,
    isToday: true,
    icon: '🎯',
  },
  {
    id: 'n3',
    type: 'meeting_reminder',
    title: 'Team Standup in 15 min',
    body: 'Starting at 11:30 on Zoom. Take a breath — you\'re prepared.',
    time: '11:15',
    isRead: true,
    isToday: true,
    icon: '📅',
  },
  {
    id: 'n4',
    type: 'finance_reminder',
    title: 'Runway check-in',
    body: 'Your runway is 4.8 months. Two upcoming expenses may nudge this — worth a glance.',
    time: '12:00',
    isRead: true,
    isToday: true,
    icon: '💸',
  },
  {
    id: 'n5',
    type: 'stale_task',
    title: 'Two tasks have been waiting',
    body: '"Back up project files" and "Schedule dentist" have been sitting for over two weeks. Revisit when ready.',
    time: '14:30',
    isRead: false,
    isToday: false,
    icon: '🕰️',
  },
  {
    id: 'n6',
    type: 'evening_review',
    title: 'How did today go?',
    body: 'You completed 2 tasks and attended 1 meeting. A gentle close before tomorrow.',
    time: 'Yesterday, 19:00',
    isRead: true,
    isToday: false,
    icon: '🌙',
  },
  {
    id: 'n7',
    type: 'milestone',
    title: 'Invoice received',
    body: 'Freelance income of $3,200 landed. Your savings rate this month is 34%.',
    time: 'Yesterday, 10:00',
    isRead: true,
    isToday: false,
    icon: '✨',
  },
];

// ─── Inbox Items ──────────────────────────────────────────────────────────────

export type InboxItemType = 'note' | 'follow_up' | 'reminder' | 'link' | 'action';
export type InboxGroup = 'needs_attention' | 'follow_up' | 'review_later';

export interface InboxItem {
  id: string;
  title: string;
  body?: string;
  type: InboxItemType;
  group: InboxGroup;
  createdAt: string;
  icon: string;
}

export const INBOX_ITEMS: InboxItem[] = [
  {
    id: 'i1',
    title: 'Reply to Marcus re: partnership',
    body: 'He sent a detailed proposal — needs a thoughtful response this week.',
    type: 'follow_up',
    group: 'needs_attention',
    createdAt: '2026-04-22',
    icon: '📨',
  },
  {
    id: 'i2',
    title: 'Renew domain — expires May 3',
    type: 'reminder',
    group: 'needs_attention',
    createdAt: '2026-04-21',
    icon: '⚠️',
  },
  {
    id: 'i3',
    title: 'Read: The Psychology of Money',
    body: 'Chapter 12 onwards. Great counterpoint to current thinking.',
    type: 'note',
    group: 'follow_up',
    createdAt: '2026-04-20',
    icon: '📖',
  },
  {
    id: 'i4',
    title: 'Call back — Dr. Liu\'s office',
    type: 'action',
    group: 'follow_up',
    createdAt: '2026-04-19',
    icon: '📞',
  },
  {
    id: 'i5',
    title: 'Check new zoning rules for home office',
    type: 'note',
    group: 'review_later',
    createdAt: '2026-04-17',
    icon: '🏛️',
  },
  {
    id: 'i6',
    title: 'Article: Deep Work routing strategies',
    body: 'Saved for weekend reading. Matches current workflow challenges.',
    type: 'link',
    group: 'review_later',
    createdAt: '2026-04-16',
    icon: '🔗',
  },
  {
    id: 'i7',
    title: 'Follow up: accountant invoice',
    type: 'follow_up',
    group: 'review_later',
    createdAt: '2026-04-15',
    icon: '🧾',
  },
];
