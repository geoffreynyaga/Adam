import { get, post } from './utils';

export interface GitHubConfigStatus {
  configured: boolean;
  github_username: string | null;
  has_token: boolean;
  tracked_repos_count: number;
}

export interface JobContext {
  id: number;
  name: string;
  slug: string;
  color_hex: string;
}

export interface TrackedRepo {
  id: number;
  repo_full_name: string;
  context_slug: string | null;
  track_prs_by_author: boolean;
  pr_labels: string;
  track_review_requests: boolean;
  issue_labels: string;
  track_assigned_issues: boolean;
  is_active: boolean;
}

export function getGitHubConfig(): Promise<GitHubConfigStatus> {
  return get('/api/integrations/github/');
}

export function saveGitHubConfig(payload: { github_username: string; token?: string }): Promise<{ status: string }> {
  return post('/api/integrations/github/', payload);
}

export function getTrackedRepos(): Promise<TrackedRepo[]> {
  return get('/api/integrations/github/repos/');
}

export function addTrackedRepo(payload: Partial<TrackedRepo>): Promise<TrackedRepo> {
  return post('/api/integrations/github/repos/', payload);
}

export function getJobContexts(): Promise<JobContext[]> {
  return get('/api/core/job-contexts/');
}

export interface LinkedTask {
  id: number;
  title: string;
  status: string;
  priority: number;
  deadline: string | null;
  is_boss_of_day: boolean;
  project_title: string | null;
}

export interface GitHubPRItem {
  id: number;
  pr_number: number;
  title: string;
  url: string;
  state: string;
  matches_tracking: boolean;
  is_merged: boolean;
  closed_at: string | null;
  merged_at: string | null;
  author: string;
  labels: string[];
  body: string;
  ai_description: string;
  ai_suggestion: string;
  last_activity_at: string | null;
  first_seen_at: string;
  repo_name: string;
  context_name: string | null;
  project_title: string | null;
  project_id: number | null;
  active_tasks: LinkedTask[];
  related_tasks: LinkedTask[];
  requires_attention: boolean;
  attention_label: string | null;
  has_suggestion: boolean;
}

export interface GitHubIssueItem {
  id: number;
  issue_number: number;
  title: string;
  url: string;
  state: string;
  matches_tracking: boolean;
  closed_at: string | null;
  author: string;
  labels: string[];
  body: string;
  ai_description: string;
  ai_suggestion: string;
  last_activity_at: string | null;
  first_seen_at: string;
  repo_name: string;
  context_name: string | null;
  project_title: string | null;
  project_id: number | null;
  active_tasks: LinkedTask[];
  related_tasks: LinkedTask[];
  requires_attention: boolean;
  attention_label: string | null;
  has_suggestion: boolean;
}

export interface GitHubActivityStats {
  open_prs: number;
  open_issues: number;
  repos_tracked: number;
  active_tasks: number;
}

export interface GitHubActivity {
  stats: GitHubActivityStats;
  prs: GitHubPRItem[];
  issues: GitHubIssueItem[];
}

export function getGitHubActivity(): Promise<GitHubActivity> {
  return get('/api/integrations/github/activity/');
}

export interface GitHubSyncResult {
  status: 'synced';
  new_prs: number;
  new_issues: number;
  followup_tasks: number;
  terminal_items: number;
  escalated_tasks: number;
  errors: string[];
}

export function triggerGitHubSync(): Promise<GitHubSyncResult> {
  return post('/api/integrations/github/sync/', {});
}

export interface GitHubComment {
  id: number;
  author: string;
  body: string;
  created_at: string | null;
}

export function getGitHubPRComments(prId: number): Promise<{ comments: GitHubComment[] }> {
  return get(`/api/integrations/github/prs/${prId}/comments/`);
}

export function getGitHubIssueComments(issueId: number): Promise<{ comments: GitHubComment[] }> {
  return get(`/api/integrations/github/issues/${issueId}/comments/`);
}
