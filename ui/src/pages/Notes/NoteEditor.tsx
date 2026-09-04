import { useCallback, useEffect, useState } from 'react';

import { Markdown } from '@/components/ui/Markdown';

interface NoteFile {
  path: string;
  name: string;
  content: string;
}

interface NoteEditorProps {
  note: NoteFile;
  onSave?: (path: string, content: string) => Promise<void>;
}

function getCsrfToken(): string {
  const match = document.cookie.match(/csrftoken=([^;]+)/);
  return match ? match[1] : '';
}

function stripFrontmatter(content: string): string {
  return content.replace(/^---\n[\s\S]*?\n---\n?/, '');
}

export function NoteEditor({ note, onSave }: NoteEditorProps) {
  const title = note.name.replace(/\.md$/, '');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note.content);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Reset edit state when a different note is selected
  useEffect(() => {
    setDraft(note.content);
    setEditing(false);
    setSaveError(null);
  }, [note.path]);

  const handleSave = useCallback(async () => {
    if (!onSave) return;
    setSaving(true);
    setSaveError(null);
    try {
      await onSave(note.path, draft);
      setEditing(false);
    } catch (e: unknown) {
      setSaveError(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }, [draft, note.path, onSave]);

  const handleCancel = () => {
    setDraft(note.content);
    setEditing(false);
    setSaveError(null);
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-surface">
      {/* Header */}
      <div className="px-8 py-4 border-b border-ink/10 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2
            className="text-lg font-semibold text-ink leading-snug truncate"
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            {title}
          </h2>
          <p className="text-[11px] text-mute mt-0.5 truncate" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
            {note.path}
          </p>
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {saveError && (
            <span className="text-xs text-red-500">{saveError}</span>
          )}
          {editing ? (
            <>
              <button
                onClick={handleCancel}
                disabled={saving}
                className="text-xs text-mute hover:text-ink-2 px-3 py-1.5 rounded transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="text-xs bg-[#D83A2E] text-white px-3 py-1.5 rounded font-medium hover:bg-[#B92E24] transition-colors disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
            </>
          ) : (
            <button
              onClick={() => { setDraft(note.content); setEditing(true); }}
              className="flex items-center gap-1.5 text-xs text-mute hover:text-ink-2 px-3 py-1.5 rounded border border-ink/15 hover:border-ink/20 transition-colors"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
              </svg>
              Edit
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      {editing ? (
        <textarea
          value={draft}
          onChange={e => setDraft(e.target.value)}
          className="flex-1 w-full resize-none px-8 py-6 text-sm text-ink-2 leading-relaxed bg-surface border-none outline-none font-mono"
          spellCheck={false}
          autoFocus
        />
      ) : (
        <div className="flex-1 overflow-y-auto px-8 py-6">
          <Markdown className="prose prose-stone prose-sm max-w-none">
            {stripFrontmatter(note.content)}
          </Markdown>
        </div>
      )}
    </div>
  );
}
