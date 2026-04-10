import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getGitHubConfig,
  saveGitHubConfig,
  getTrackedRepos,
  addTrackedRepo,
  getJobContexts,
  type TrackedRepo,
  type JobContext,
} from '@/api/integrations.api';
import { SettingsRow, SettingsSection } from './SettingsSection';

// ─── GitHub token help text ───────────────────────────────────────────────────

function TokenHelp() {
  const [open, setOpen] = useState(false);
  return (
    <div className="px-5 pb-4">
      <button
        onClick={() => setOpen(v => !v)}
        className="text-xs text-[#EA580C] hover:underline transition-colors"
      >
        {open ? 'Hide token instructions' : 'How do I get a token?'}
      </button>
      {open && (
        <ol className="mt-3 space-y-1.5 text-xs text-stone-600 list-decimal list-inside leading-relaxed">
          <li>
            Go to{' '}
            <span className="font-mono bg-stone-100 px-1 rounded text-stone-700">
              github.com/settings/tokens
            </span>
          </li>
          <li>Click "Generate new token (classic)"</li>
          <li>Give it a note, e.g. "ADAM"</li>
          <li>
            Select scope:{' '}
            <span className="font-mono bg-stone-100 px-1 rounded text-stone-700">public_repo</span>
            {' '}(read-only is enough for public repos)
          </li>
          <li>Click "Generate token" and copy it — it starts with <span className="font-mono bg-stone-100 px-1 rounded text-stone-700">ghp_</span></li>
          <li>Paste it in the field above and save</li>
        </ol>
      )}
    </div>
  );
}

// ─── Add repo form ────────────────────────────────────────────────────────────

function AddRepoForm({ onAdded }: { onAdded: () => void }) {
  const [value, setValue] = useState('');
  const [contextSlug, setContextSlug] = useState('');
  const [error, setError] = useState('');

  const { data: contexts = [] } = useQuery<JobContext[]>({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
  });

  const mutation = useMutation({
    mutationFn: (repoFullName: string) =>
      addTrackedRepo({
        repo_full_name: repoFullName,
        is_active: true,
        context_slug: contextSlug || undefined,
      }),
    onSuccess: () => {
      setValue('');
      setContextSlug('');
      setError('');
      onAdded();
    },
    onError: (err: Error) => setError(err.message || 'Could not add repo.'),
  });

  const submit = () => {
    const cleaned = value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/+$/, '');
    if (!cleaned.includes('/')) {
      setError('Format must be owner/repo, e.g. canonical/multipass');
      return;
    }
    if (!contextSlug) {
      setError('Select a context so tasks get the right attribution.');
      return;
    }
    mutation.mutate(cleaned);
  };

  return (
    <div className="px-5 py-3 border-t border-stone-100">
      <p className="text-xs font-medium text-stone-600 mb-2">Add repository</p>
      <div className="flex gap-2">
        <input
          type="text"
          value={value}
          onChange={e => setValue(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && submit()}
          placeholder="owner/repo or full GitHub URL"
          className="flex-1 min-h-[36px] rounded-lg border border-stone-200 px-3 text-sm text-stone-800 placeholder:text-stone-400 focus:border-[#EA580C] focus:outline-none focus:ring-2 focus:ring-orange-100"
        />
        <select
          value={contextSlug}
          onChange={e => setContextSlug(e.target.value)}
          className="min-h-[36px] rounded-lg border border-stone-200 px-2 text-sm text-stone-800 focus:border-[#EA580C] focus:outline-none focus:ring-2 focus:ring-orange-100 bg-white"
        >
          <option value="">Context</option>
          {contexts.map(c => (
            <option key={c.slug} value={c.slug}>{c.name}</option>
          ))}
        </select>
        <button
          onClick={submit}
          disabled={mutation.isPending}
          className="px-3 py-1.5 bg-[#111827] text-white text-xs font-semibold rounded-lg hover:bg-stone-800 transition-colors disabled:opacity-50"
        >
          {mutation.isPending ? 'Adding…' : 'Add'}
        </button>
      </div>
      {error && <p className="mt-1.5 text-xs text-red-500">{error}</p>}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function GitHubConfigSection() {
  const queryClient = useQueryClient();

  const { data: configStatus, isLoading: configLoading } = useQuery({
    queryKey: ['github-config'],
    queryFn: getGitHubConfig,
  });

  const { data: repos = [], isLoading: reposLoading } = useQuery({
    queryKey: ['github-repos'],
    queryFn: getTrackedRepos,
  });

  const [username, setUsername] = useState('');
  const [token, setToken] = useState('');
  const [saved, setSaved] = useState(false);

  const saveMutation = useMutation({
    mutationFn: saveGitHubConfig,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['github-config'] });
      setToken('');
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  const handleSave = () => {
    const payload: { github_username: string; token?: string } = {
      github_username: (username || configStatus?.github_username || '').trim(),
    };
    if (token.trim()) payload.token = token.trim();
    saveMutation.mutate(payload);
  };

  const isConnected = configStatus?.configured && configStatus?.has_token;

  return (
    <>
      <SettingsSection
        title="GitHub"
        description="Connect GitHub to auto-create tasks from PRs and issues."
      >
        {/* Status row */}
        <SettingsRow label="Connection status">
          {configLoading ? (
            <div className="h-4 w-20 rounded bg-stone-100 animate-pulse" />
          ) : (
            <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${isConnected ? 'text-green-600' : 'text-stone-400'}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-green-500' : 'bg-stone-300'}`} />
              {isConnected ? 'Connected' : 'Not configured'}
            </span>
          )}
        </SettingsRow>

        {/* Username */}
        <SettingsRow label="GitHub username" description="Your GitHub login handle">
          <input
            type="text"
            value={username || configStatus?.github_username || ''}
            onChange={e => setUsername(e.target.value.replace(/^@+/, ''))}
            placeholder="e.g. octocat (not @octocat or email)"
            className="w-44 min-h-[34px] rounded-lg border border-stone-200 px-3 text-sm text-stone-800 placeholder:text-stone-400 focus:border-[#EA580C] focus:outline-none focus:ring-2 focus:ring-orange-100"
          />
        </SettingsRow>

        {/* Token */}
        <SettingsRow
          label="Personal access token"
          description={configStatus?.has_token ? 'Token is set — enter a new one to replace it' : 'Required to poll private activity'}
        >
          <input
            type="password"
            value={token}
            onChange={e => setToken(e.target.value)}
            placeholder={configStatus?.has_token ? '●●●●●●●● (set)' : 'ghp_...'}
            className="w-44 min-h-[34px] rounded-lg border border-stone-200 px-3 text-sm text-stone-800 placeholder:text-stone-400 focus:border-[#EA580C] focus:outline-none focus:ring-2 focus:ring-orange-100"
          />
        </SettingsRow>

        {/* Save button */}
        <div className="px-5 py-3 border-t border-stone-100 flex items-center gap-3">
          <button
            onClick={handleSave}
            disabled={saveMutation.isPending}
            className="px-4 py-1.5 bg-[#EA580C] text-white text-xs font-bold rounded-lg hover:bg-orange-700 transition-colors disabled:opacity-50"
          >
            {saveMutation.isPending ? 'Saving…' : 'Save'}
          </button>
          {saved && <span className="text-xs text-green-600 font-medium">Saved</span>}
          {saveMutation.isError && (
            <span className="text-xs text-red-500">Save failed. Try again.</span>
          )}
        </div>

        {/* Token instructions (collapsible) */}
        <TokenHelp />
      </SettingsSection>

      {/* Tracked repos */}
      <SettingsSection
        title="Tracked repositories"
        description={`${repos.filter(r => r.is_active).length} active repo${repos.length !== 1 ? 's' : ''}`}
      >
        {reposLoading ? (
          [1, 2].map(i => <div key={i} className="h-10 mx-4 mb-2 rounded-lg bg-stone-100 animate-pulse" />)
        ) : repos.length === 0 ? (
          <p className="px-5 py-3 text-sm text-stone-400 italic">
            No repos tracked yet. Add one below.
          </p>
        ) : (
          repos.map(repo => (
            <RepoRow
              key={repo.id}
              repo={repo}
              onRemoved={() => queryClient.invalidateQueries({ queryKey: ['github-repos'] })}
            />
          ))
        )}
        <AddRepoForm onAdded={() => queryClient.invalidateQueries({ queryKey: ['github-repos'] })} />
      </SettingsSection>
    </>
  );
}

// ─── Single repo row ──────────────────────────────────────────────────────────

function RepoRow({ repo, onRemoved }: { repo: TrackedRepo; onRemoved: () => void }) {
  const [confirming, setConfirming] = useState(false);

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const csrfRes = await fetch(`/api/integrations/github/repos/${repo.id}/`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'X-CSRFToken': document.cookie.match(/csrftoken=([^;]+)/)?.[1] ?? '' },
      });
      if (!csrfRes.ok && csrfRes.status !== 204) throw new Error('Delete failed');
    },
    onSuccess: onRemoved,
  });

  return (
    <div className="flex items-center justify-between px-5 py-3 border-t border-stone-50 first:border-t-0">
      <div>
        <p className="text-sm text-stone-800 font-mono">{repo.repo_full_name}</p>
        <p className="text-xs text-stone-400 mt-0.5">
          {[
            repo.track_prs_by_author && 'my PRs',
            repo.track_review_requests && 'review requests',
            repo.pr_labels && `label: ${repo.pr_labels}`,
            repo.track_assigned_issues && 'assigned issues',
          ].filter(Boolean).join(' · ') || 'no filters set'}
        </p>
      </div>
      {confirming ? (
        <div className="flex items-center gap-2">
          <span className="text-xs text-stone-500">Remove?</span>
          <button
            onClick={() => deleteMutation.mutate()}
            className="text-xs text-red-500 hover:text-red-700 font-medium"
          >
            Yes
          </button>
          <button onClick={() => setConfirming(false)} className="text-xs text-stone-400 hover:text-stone-600">
            Cancel
          </button>
        </div>
      ) : (
        <button
          onClick={() => setConfirming(true)}
          className="text-xs text-stone-400 hover:text-red-500 transition-colors"
        >
          Remove
        </button>
      )}
    </div>
  );
}
