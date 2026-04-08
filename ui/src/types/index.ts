// ─── Domain enums ────────────────────────────────────────────────────────────

export type JobContext = string;
export type TaskStatus = 'active' | 'completed' | 'snoozed' | 'stale';
export type VillainLevel = 'normal' | 'boss';
export type MoodScore = 0 | 1 | 2 | 3 | 4 | 5;
export type MoodCaptureMode = 'now' | 'range';
export type MoodFactor =
  | 'burnout'
  | 'imbalance'
  | 'crash_out'
  | 'lack_of_sleep'
  | 'anxious'
  | 'restless'
  | 'overstimulated'
  | 'lonely'
  | 'clear'
  | 'grounded';
export type DistractionType = 'youtube' | 'phone_call' | 'social_media' | 'procrastination' | 'other';
export type FocusStep = 'select' | 'active' | 'complete';
export type ChatRole = 'user' | 'ai';
export type NoteTab = 'all' | 'canonical' | 'drones' | 'personal' | 'people' | 'learning';
export type AchievementStatus = 'earned' | 'locked';
export type IntegrationStatus = 'connected' | 'disconnected';
export type RelationshipStrength = 'green' | 'amber' | 'red';
export type ContactChannel = 'email' | 'whatsapp' | 'meet' | 'mattermost' | 'call' | 'sms';
export type UrgencyLevel = 'critical' | 'overdue' | 'due-today' | 'urgent' | 'soon' | 'normal';
export type TaskSource = 'github' | 'gmail' | 'meet' | 'mattermost' | 'calendar' | 'manual';
export type CaptureStatus = 'pending' | 'processing' | 'done' | 'failed';

export interface CaptureMetadata {
  contextHint?: JobContext;
  typeHints: string[];
  mentions: string[];  // contact ids
}

export interface PendingCapture {
  id: string;
  raw: string;
  meta: CaptureMetadata;
  capturedAt: string;
  status: CaptureStatus;
}

// ─── Task ─────────────────────────────────────────────────────────────────────

export interface SubTask {
  id: string;
  title: string;
  estimatedMinutes: number;
  deadline?: string;   // ISO datetime string for hour-level precision
  status: 'active' | 'completed';
}

export interface Task {
  id: string;
  title: string;
  aiDescription?: string;
  priority: 1 | 2 | 3 | 4 | 5;
  jobContext: JobContext;
  source?: TaskSource;
  deadline?: string;          // ISO datetime string
  tags: string[];
  villainLevel: VillainLevel;
  estimatedMinutes: number;
  actualMinutes?: number;
  status: TaskStatus;
  progress: number;           // 0–100
  createdAt: string;
  completedAt?: string;
  subtasks?: SubTask[];
  currentSubtaskId?: string;
  project?: { id: string; title: string } | null;
  collaborators?: { id: number; handle: string }[];
}

export interface StaleItem {
  taskId: string;
  title: string;
  daysSinceTouch: number;
  jobContext: JobContext;
}

// ─── People ───────────────────────────────────────────────────────────────────

export interface Interaction {
  id: string;
  date: string;
  type: 'call' | 'email' | 'meeting' | 'message' | 'no_response';
  note: string;
}

export interface EffortEntry {
  id: string;
  date: string;
  description: string;
  responded: boolean;
}

export interface Contact {
  id: string;
  name: string;
  initials: string;
  org: string;
  orgColour?: string;
  jobContext: JobContext;
  relationshipScore: number;
  relationshipStrength: RelationshipStrength;
  lastContactDate: string;
  hasOverdueFollowUp: boolean;
  followUpDueDate?: string;
  preferredChannels: ContactChannel[];
  interactionTimeline: Interaction[];
  effortLog: EffortEntry[];
  mapX: number;
  mapY: number;
}

// ─── Focus ────────────────────────────────────────────────────────────────────

export interface DistractionLog {
  type: DistractionType;
  count: number;
}

export interface FocusSession {
  id: string;
  taskId: string;
  plannedMinutes: number;
  actualMinutes: number;
  distractions: DistractionLog[];
  xpEarned: number;
  damageDealt: number;
  status: 'active' | 'completed' | 'ended_early';
}

// ─── Mood ─────────────────────────────────────────────────────────────────────

export interface MoodEntry {
  id: string;
  score: MoodScore;
  note?: string;
  factors: MoodFactor[];
  loggedAt: string;
  mode: MoodCaptureMode;
  periodLabel: string;
  startHour?: string;
  endHour?: string;
}

// ─── Gamification ─────────────────────────────────────────────────────────────

export interface UserProfile {
  id: string;
  name: string;
  firstName: string;
  initials: string;
  level: number;
  xp: number;
  xpToNextLevel: number;
  currentStreak: number;
  longestStreak: number;
  efDebtScore: number;
}

export interface Achievement {
  id: string;
  label: string;
  description: string;
  icon: string;
  status: AchievementStatus;
  earnedAt?: string;
}

// ─── Metrics ──────────────────────────────────────────────────────────────────

export interface WeeklyMetrics {
  tasksDefeated: number;
  focusHours: number;
  efDebtScore: number;
}

export interface DualJobRow {
  metric: string;
  canonical: string | number;
  precisionDrones: string | number;
  personal: string | number;
}

// ─── Calendar ─────────────────────────────────────────────────────────────────

export interface CalendarEvent {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  jobContext: JobContext;
}

// ─── Chat ─────────────────────────────────────────────────────────────────────

export interface ActionCardData {
  type: 'task_created' | 'draft_message';
  task?: Task;
  draftText?: string;
}

export interface ChatMessageType {
  id: string;
  role: ChatRole;
  content: string;
  timestamp: string;
  actionCard?: ActionCardData;
}

// ─── Notes ────────────────────────────────────────────────────────────────────

export interface Note {
  id: string;
  title: string;
  preview: string;
  content: string;
  tab: NoteTab;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  wordCount: number;
}

// ─── Settings ─────────────────────────────────────────────────────────────────

export interface JobContextSetting {
  id: number;
  name: string;
  slug: string;
  colorHex: string;
}

export interface Integration {
  name: string;
  status: IntegrationStatus;
  lastSyncAt?: string;
}
