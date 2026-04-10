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
