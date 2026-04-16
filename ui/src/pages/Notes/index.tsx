import { FileTree, TreeNode } from './FileTree';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { NoteEditor } from './NoteEditor';

interface NoteFile {
  path: string;
  name: string;
  content: string;
}

function getCsrfToken(): string {
  const match = document.cookie.match(/csrftoken=([^;]+)/);
  return match ? match[1] : '';
}

export function Notes() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tree, setTree] = useState<TreeNode[]>([]);
  const [loadingTree, setLoadingTree] = useState(true);
  const [selectedPath, setSelectedPath] = useState<string | null>(
    searchParams.get('path')
  );
  const [note, setNote] = useState<NoteFile | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);

  // Fetch tree on mount
  useEffect(() => {
    fetch('/api/notes/tree/', { credentials: 'include' })
      .then(r => r.json())
      .then(data => setTree(data.tree ?? []))
      .catch(() => setTree([]))
      .finally(() => setLoadingTree(false));
  }, []);

  // Fetch file content when selection changes
  useEffect(() => {
    if (!selectedPath) {
      setNote(null);
      return;
    }
    setLoadingFile(true);
    fetch(`/api/notes/file/?path=${encodeURIComponent(selectedPath)}`, { credentials: 'include' })
      .then(r => {
        if (!r.ok) throw new Error('not found');
        return r.json();
      })
      .then(data => setNote({ path: data.path, name: data.name, content: data.content }))
      .catch(() => {
        setNote(null);
        setSelectedPath(null);
        setSearchParams({});
      })
      .finally(() => setLoadingFile(false));
  }, [selectedPath]);

  function selectNote(path: string) {
    setSelectedPath(path);
    setSearchParams({ path });
  }

  const handleSave = async (path: string, content: string) => {
    const res = await fetch('/api/notes/file/save/', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': getCsrfToken(),
      },
      body: JSON.stringify({ path, content }),
    });
    if (!res.ok) throw new Error(`Save failed: ${res.status}`);
    // Update local note content so the view reflects the save
    setNote(prev => prev ? { ...prev, content } : prev);
  };

  return (
    <div className="flex h-full overflow-hidden">
      {/* ── File tree panel ── */}
      <div className="w-56 flex-shrink-0 border-r border-stone-200 flex flex-col bg-white overflow-hidden">
        <div className="px-3 py-3 border-b border-stone-100 flex items-center justify-between">
          <span
            className="text-[10px] font-bold uppercase tracking-widest text-stone-400"
            style={{ fontFamily: 'Syne, ui-sans-serif' }}
          >
            Notes
          </span>
        </div>
        <div className="flex-1 overflow-y-auto py-1">
          {loadingTree ? (
            <p className="text-xs text-stone-300 px-4 py-3">Loading...</p>
          ) : tree.length === 0 ? (
            <p className="text-xs text-stone-300 px-4 py-3">No notes found.</p>
          ) : (
            <FileTree
              nodes={tree}
              selectedPath={selectedPath}
              onSelect={selectNote}
            />
          )}
        </div>
      </div>

      {/* ── Editor panel ── */}
      {loadingFile ? (
        <div className="flex-1 flex items-center justify-center bg-white">
          <p className="text-sm text-stone-300">Loading file...</p>
        </div>
      ) : note ? (
        <NoteEditor note={note} onSave={handleSave} />
      ) : (
        <div className="flex-1 flex items-center justify-center bg-white select-none">
          <p className="text-sm text-stone-300">Select a file to read</p>
        </div>
      )}
    </div>
  );
}

