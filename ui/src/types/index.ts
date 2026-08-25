// ─── Domain enums ────────────────────────────────────────────────────────────

export type JobContext = string;
export type TaskStatus = 'active' | 'completed' | 'snoozed' | 'stale';
export type VillainLevel = 'normal' | 'boss';
export type MoodScore = 0 | 1 | 2 | 3 | 4 | 5;
export type MoodCaptureMode = 'now' | 'range';
export type MoodLabel =
  | 'angry'
  | 'sad'
  | 'anxious'
  | 'guilty'
  | 'ashamed'
  | 'rejected'
  | 'criticized'
  | 'dismissed'
  | 'celebratory'
  | 'happy'
  | 'appreciated'
  | 'burnout'
  | 'restless'
  | 'lonely'
  | 'overstimulated'
  | 'hyperfocused'
  | 'procrastinating'
  | 'tired'
  | 'hungry'
  | 'clear'
  | 'grounded';
// Kept for backwards compat with any remaining references; prefer MoodLabel
type MoodFactor = MoodLabel;
export type DistractionType =
  | 'mattermost'
  | 'phone'
  | 'email'
  | 'social_media'
  | 'person'
  | 'hunger'
  | 'fatigue'
  | 'anxiety'
  | 'hyperfocus_drift'
  | 'environment'
  | 'other';
type FocusStep = 'select' | 'active' | 'complete';
type ChatRole = 'user' | 'ai';
type NoteTab = string;
export type AchievementStatus = 'earned' | 'locked';
type IntegrationStatus = 'connected' | 'disconnected';
export type RelationshipStrength = 'green' | 'amber' | 'red';
export type ContactChannel = 'email' | 'whatsapp' | 'meet' | 'mattermost' | 'call' | 'sms';
export type UrgencyLevel = 'critical' | 'overdue' | 'due-today' | 'urgent' | 'soon' | 'normal';
export type TaskSource =
  | 'github'
  | 'gmail'
  | 'meet'
  | 'mattermost'
  | 'calendar'
  | 'manual'
  | 'ai_meeting_extract';
type CaptureStatus = 'pending' | 'processing' | 'done' | 'failed';

export interface CaptureMetadata {
  contextHint?: JobContext;
  typeHints: string[];
  mentions: string[]; // contact ids
}

interface PendingCapture {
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
  status: 'active' | 'completed' | 'snoozed' | 'stale';
  order: number;
  completedAt?: string;
}

export interface Task {
  id: string;
  title: string;
  aiDescription?: string;
  priority: 1 | 2 | 3 | 4 | 5;
  jobContext: JobContext;
  source?: TaskSource;
  deadline?: string; // ISO datetime string
  tags: string[];
  villainLevel: VillainLevel;
  isBossOfDay: boolean;
  estimatedMinutes: number;
  actualMinutes?: number;
  status: TaskStatus;
  progress: number; // 0–100
  createdAt: string;
  completedAt?: string;
  completionSignal?: string;
  nextAction?: string;
  snoozedUntil?: string | null;
  deferredUntil?: string | null;
  isHighStakes?: boolean;
  stakesReason?: string;
  subtasks?: SubTask[];
  currentSubtaskId?: string;
  project?: { id: string; title: string } | null;
  collaborators?: { id: string; handle: string }[];
  nudge?: string | null;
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
  id: number;
  score: MoodScore | null;
  energy: number | null;
  labels: MoodLabel[];
  note?: string;
  capturedAt: string;
  mode: MoodCaptureMode;
  rangeStart?: string;
  rangeEnd?: string;
  role: string;
  sourceKind: string;
  focusSession?: number | null;
  transaction?: number | null;
  meeting?: number | null;
  task?: number | null;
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

// ─── Calendar ─────────────────────────────────────────────────────────────────

interface CalendarEvent {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  jobContext: JobContext;
}

// ─── Chat ─────────────────────────────────────────────────────────────────────

interface ActionCardData {
  type: 'task_created' | 'draft_message';
  task?: Task;
  draftText?: string;
}

interface ChatMessageType {
  id: string;
  role: ChatRole;
  content: string;
  timestamp: string;
  actionCard?: ActionCardData;
}

// ─── Notes ────────────────────────────────────────────────────────────────────

interface Note {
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

interface Integration {
  name: string;
  status: IntegrationStatus;
  lastSyncAt?: string;
}
