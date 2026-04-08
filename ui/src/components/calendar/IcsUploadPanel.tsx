import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { cn } from '@/lib/utils';
import {
  CalendarFeed,
  ImportBatch,
  createFeed,
  getFeeds,
  importIcs,
} from '@/api/calendar.api';

// ─── Sub-components ───────────────────────────────────────────────────────────

function FieldLabel({ children }: { children: string }) {
  return (
    <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5"
       style={{ fontFamily: 'Syne, ui-sans-serif' }}>
      {children}
    </p>
  );
}

function BatchSummary({ batch }: { batch: ImportBatch }) {
  const statusColor = batch.status === 'success'
    ? 'text-green-700 bg-green-50 border-green-200'
    : batch.status === 'partial'
    ? 'text-amber-700 bg-amber-50 border-amber-200'
    : 'text-red-700 bg-red-50 border-red-200';

  return (
    <div className={cn('rounded-lg border px-4 py-3 space-y-2 text-sm', statusColor)}>
      <p className="font-semibold capitalize">{batch.status === 'success' ? 'Import complete' : batch.status === 'partial' ? 'Import finished with warnings' : 'Import failed'}</p>
      {batch.status !== 'failed' && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          <span className="text-stone-500">Events seen</span>
          <span className="font-medium text-stone-700">{batch.events_seen_count}</span>
          <span className="text-stone-500">Created</span>
          <span className="font-medium text-green-700">{batch.events_created_count}</span>
          <span className="text-stone-500">Updated</span>
          <span className="font-medium text-stone-700">{batch.events_updated_count}</span>
          <span className="text-stone-500">Unchanged</span>
          <span className="font-medium text-stone-400">{batch.events_unchanged_count}</span>
          {batch.events_missing_count > 0 && (
            <>
              <span className="text-stone-500">Missing</span>
              <span className="font-medium text-amber-600">{batch.events_missing_count}</span>
            </>
          )}
        </div>
      )}
      {batch.error_text && (
        <p className="text-xs text-red-600 break-words">{batch.error_text}</p>
      )}
    </div>
  );
}

// ─── Drop zone ────────────────────────────────────────────────────────────────

function DropZone({
  onFile,
  disabled,
}: {
  onFile: (file: File) => void;
  disabled: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      if (disabled) return;
      const file = e.dataTransfer.files[0];
      if (file?.name.endsWith('.ics')) onFile(file);
    },
    [disabled, onFile],
  );

  return (
    <div
      onDragOver={e => { e.preventDefault(); if (!disabled) setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={() => !disabled && inputRef.current?.click()}
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 cursor-pointer transition-colors select-none',
        dragging
          ? 'border-[#EA580C] bg-orange-50'
          : 'border-stone-200 hover:border-stone-300 hover:bg-stone-50',
        disabled && 'opacity-50 pointer-events-none',
      )}
    >
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-stone-300">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="17 8 12 3 7 8" />
        <line x1="12" y1="3" x2="12" y2="15" />
      </svg>
      <div className="text-center">
        <p className="text-sm font-medium text-stone-700">Drop an ICS file here</p>
        <p className="text-xs text-stone-400 mt-0.5">or <span className="text-[#EA580C] underline">browse files</span></p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".ics"
        className="hidden"
        onChange={e => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = '';
        }}
      />
    </div>
  );
}

// ─── Panel ────────────────────────────────────────────────────────────────────

interface IcsUploadPanelProps {
  open: boolean;
  onClose: () => void;
}

export function IcsUploadPanel({ open, onClose }: IcsUploadPanelProps) {
  const queryClient = useQueryClient();

  const [selectedFeedId, setSelectedFeedId] = useState<number | null>(null);
  const [feedQuery, setFeedQuery] = useState('');
  const [feedPickerOpen, setFeedPickerOpen] = useState(false);
  const [newFeedName, setNewFeedName] = useState('');
  const [showNewFeed, setShowNewFeed] = useState(false);
  const [lastBatch, setLastBatch] = useState<ImportBatch | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const feedPickerRef = useRef<HTMLDivElement>(null);

  const { data: feeds = [] } = useQuery({
    queryKey: ['calendar-feeds'],
    queryFn: getFeeds,
    enabled: open,
  });

  const selectedFeed = feeds.find(f => f.id === selectedFeedId) ?? feeds[0] ?? null;
  const feedId = selectedFeed?.id ?? null;

  const filteredFeeds = feedQuery.trim()
    ? feeds.filter(f => f.name.toLowerCase().includes(feedQuery.trim().toLowerCase()))
    : feeds;

  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (feedPickerRef.current && !feedPickerRef.current.contains(e.target as Node)) {
        setFeedPickerOpen(false);
        // Restore input to selected feed name on blur
        setFeedQuery('');
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  const newFeedMutation = useMutation({
    mutationFn: (name: string) => createFeed({ name }),
    onSuccess: (feed: CalendarFeed) => {
      queryClient.invalidateQueries({ queryKey: ['calendar-feeds'] });
      setSelectedFeedId(feed.id);
      setNewFeedName('');
      setShowNewFeed(false);
    },
    onError: () => setUploadError('Could not create feed.'),
  });

  const importMutation = useMutation({
    mutationFn: ({ fId, file }: { fId: number; file: File }) => importIcs(fId, file),
    onSuccess: (batch: ImportBatch) => {
      queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
      setLastBatch(batch);
      setUploadError(null);
    },
    onError: (err: Error) => {
      setUploadError(err.message);
      setLastBatch(null);
    },
  });

  function handleFile(file: File) {
    if (!feedId) {
      setUploadError('Select or create a feed first.');
      return;
    }
    setLastBatch(null);
    setUploadError(null);
    importMutation.mutate({ fId: feedId, file });
  }

  function handleClose() {
    onClose();
    setTimeout(() => {
      setLastBatch(null);
      setUploadError(null);
      setShowNewFeed(false);
      setNewFeedName('');
      setFeedQuery('');
      setFeedPickerOpen(false);
    }, 300);
  }

  const isPending = importMutation.isPending;

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            className="fixed inset-0 z-40 bg-black/20"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={handleClose}
          />

          {/* Panel */}
          <motion.div
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-full flex-col bg-white shadow-xl sm:w-[420px] sm:max-w-[420px]"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          >
            {/* Header */}
            <div className="flex items-center justify-between flex-shrink-0 px-4 py-5 border-b border-stone-100 sm:px-6">
              <p className="text-sm font-bold text-stone-900" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
                Import ICS
              </p>
              <button
                onClick={handleClose}
                className="p-1 -mr-1 transition-colors text-stone-400 hover:text-stone-700"
                aria-label="Close"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 space-y-5">

              {/* Feed selector — searchable combobox */}
              <div>
                <FieldLabel>Calendar feed</FieldLabel>
                <div ref={feedPickerRef} className="relative">
                  <input
                    type="text"
                    placeholder={selectedFeed ? selectedFeed.name : 'Search or create a feed…'}
                    value={feedQuery}
                    onChange={e => { setFeedQuery(e.target.value); setFeedPickerOpen(true); }}
                    onFocus={() => setFeedPickerOpen(true)}
                    className="w-full px-3 py-2 pr-8 text-sm transition-colors border rounded-lg border-stone-200 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300"
                  />
                  {/* Selected indicator */}
                  {selectedFeed && !feedQuery && (
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#EA580C" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>
                    </span>
                  )}

                  {feedPickerOpen && (
                    <div className="absolute left-0 right-0 z-20 mt-1.5 bg-white border border-stone-200 rounded-lg shadow-lg overflow-hidden">
                      <div className="overflow-y-auto max-h-48 py-1">
                        {filteredFeeds.length > 0 ? (
                          filteredFeeds.map(feed => (
                            <button
                              key={feed.id}
                              type="button"
                              onPointerDown={e => e.preventDefault()}
                              onClick={() => {
                                setSelectedFeedId(feed.id);
                                setFeedQuery('');
                                setFeedPickerOpen(false);
                              }}
                              className={cn(
                                'w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors',
                                feed.id === feedId
                                  ? 'bg-orange-50 text-stone-900'
                                  : 'text-stone-700 hover:bg-stone-50',
                              )}
                            >
                              <span className="flex-1 truncate">{feed.name}</span>
                              {feed.id === feedId && (
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#EA580C" strokeWidth="2.5" strokeLinecap="round" className="flex-shrink-0"><polyline points="20 6 9 17 4 12"/></svg>
                              )}
                            </button>
                          ))
                        ) : (
                          <p className="px-3 py-2 text-sm text-stone-400">No matching feeds.</p>
                        )}
                      </div>

                      {/* New feed row */}
                      <div className="border-t border-stone-100 px-3 py-2">
                        {!showNewFeed ? (
                          <button
                            type="button"
                            onPointerDown={e => e.preventDefault()}
                            onClick={() => setShowNewFeed(true)}
                            className="flex items-center gap-1.5 text-xs text-stone-400 hover:text-[#EA580C] transition-colors"
                          >
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            New feed
                          </button>
                        ) : (
                          <div className="flex items-center gap-2">
                            <input
                              autoFocus
                              type="text"
                              placeholder="Feed name…"
                              value={newFeedName}
                              onChange={e => setNewFeedName(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter' && newFeedName.trim()) newFeedMutation.mutate(newFeedName.trim());
                                if (e.key === 'Escape') { setShowNewFeed(false); setNewFeedName(''); }
                              }}
                              className="flex-1 border border-stone-200 rounded-md px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-orange-200"
                            />
                            <button
                              type="button"
                              disabled={!newFeedName.trim() || newFeedMutation.isPending}
                              onClick={() => newFeedMutation.mutate(newFeedName.trim())}
                              className="px-2.5 py-1 rounded-md bg-stone-900 text-white text-xs font-medium disabled:opacity-40 hover:bg-stone-700 transition-colors"
                            >
                              {newFeedMutation.isPending ? '…' : 'Create'}
                            </button>
                            <button
                              type="button"
                              onClick={() => { setShowNewFeed(false); setNewFeedName(''); }}
                              className="text-xs text-stone-400 hover:text-stone-700 transition-colors"
                            >
                              ✕
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Drop zone */}
              <div>
                <FieldLabel>ICS file</FieldLabel>
                <DropZone onFile={handleFile} disabled={isPending || !feedId} />
                <p className="mt-2 text-xs text-stone-400">
                  Events are upserted — re-importing the same file is safe. Notes and manual edits are preserved.
                </p>
              </div>

              {/* Progress */}
              {isPending && (
                <div className="flex items-center gap-3 rounded-lg border border-stone-200 px-4 py-3 text-sm text-stone-600">
                  <svg className="animate-spin text-[#EA580C]" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                  </svg>
                  <span>Parsing and importing events…</span>
                </div>
              )}

              {/* Result */}
              {!isPending && lastBatch && <BatchSummary batch={lastBatch} />}

              {/* Error */}
              {!isPending && uploadError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 space-y-1">
                  <p className="font-medium">Import failed</p>
                  <p className="text-xs text-red-600 break-words">{uploadError}</p>
                </div>
              )}

            </div>

            {/* Footer */}
            <div className="flex-shrink-0 px-4 py-4 border-t border-stone-100 sm:px-6 flex items-center justify-between">
              <p className="text-xs text-stone-400">
                {lastBatch?.status === 'success' ? 'Calendar updated.' : 'Select a feed and drop your ICS file.'}
              </p>
              <button
                onClick={handleClose}
                className="px-4 py-2 text-sm transition-colors text-stone-500 hover:text-stone-800"
              >
                {lastBatch ? 'Done' : 'Cancel'}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
