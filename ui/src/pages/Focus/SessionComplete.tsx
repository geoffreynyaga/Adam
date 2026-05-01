import type { DistractionType, MoodScore, Task } from '@/types';
import { useLocation, useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/Button';
import { DUMMY_FOCUS_SESSION } from '@/data/dummy';
import { SessionReportCard } from '@/components/focus/SessionReportCard';
import { parseSessionText } from '@/api/focus.api';
import { useCreateMood } from '@/lib/mood';
import { useState } from 'react';

interface SessionState {
  task: Task;
  distractionCounts: Partial<Record<DistractionType, number>>;
  elapsedMinutes: number;
  status: 'completed' | 'ended_early';
  sessionId: number | null;
}

function PostSessionMoodPrompt({
  sessionId,
  onSkip,
}: {
  sessionId: number | null;
  onSkip: () => void;
}) {
  const [score, setScore] = useState<MoodScore | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [note, setNote] = useState('');
  const [sentenceMode, setSentenceMode] = useState(false);
  const [sentence, setSentence] = useState('');
  const [parsePending, setParsePending] = useState(false);
  const [parseResult, setParseResult] = useState<string | null>(null);
  const createMood = useCreateMood();

  function handleSave() {
    createMood.mutate(
      {
        score: score ?? undefined,
        energy: energy ?? undefined,
        note: note.trim() || undefined,
        role: 'post',
        source_kind: 'focus_session_ui',
        focus_session: sessionId ?? undefined,
        captured_at: new Date().toISOString(),
      },
      { onSuccess: onSkip },
    );
  }

  async function handleParseSentence() {
    if (!sessionId || !sentence.trim()) return;
    setParsePending(true);
    setParseResult(null);
    try {
      const res = await parseSessionText(sessionId, sentence, 0);
      const count = res.actions.length;
      setParseResult(count === 0 ? 'Nothing to parse' : `Saved ${count} event${count !== 1 ? 's' : ''}`);
      setSentence('');
    } catch {
      setParseResult('Parse failed');
    } finally {
      setParsePending(false);
    }
  }

  const canSave = score !== null || energy !== null;

  return (
    <div className="border border-stone-100 rounded-xl bg-stone-50 p-5 max-w-sm mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-stone-800">How did that session feel?</p>
        <button onClick={onSkip} className="text-xs text-stone-400 hover:text-stone-600">Skip</button>
      </div>

      <div>
        <p className="text-[11px] font-medium uppercase tracking-wide text-stone-400 mb-2">Mood</p>
        <div className="flex gap-2">
          {[0, 1, 2, 3, 4, 5].map(v => (
            <button
              key={v}
              onClick={() => setScore(v as MoodScore)}
              className={`flex-1 py-1.5 text-xs rounded-md border transition-colors ${
                score === v
                  ? 'border-stone-400 bg-white text-stone-900 font-semibold'
                  : 'border-stone-200 bg-white text-stone-500 hover:border-stone-300'
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-[11px] font-medium uppercase tracking-wide text-stone-400 mb-2">Energy</p>
        <div className="flex gap-2">
          {[0, 1, 2, 3, 4, 5].map(v => (
            <button
              key={v}
              onClick={() => setEnergy(v)}
              className={`flex-1 py-1.5 text-xs rounded-md border transition-colors ${
                energy === v
                  ? 'border-stone-400 bg-stone-100 text-stone-900 font-semibold'
                  : 'border-stone-200 bg-white text-stone-500 hover:border-stone-300'
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      {!sentenceMode ? (
        <button
          onClick={() => setSentenceMode(true)}
          className="text-xs text-stone-400 hover:text-stone-600 transition-colors"
        >
          Or describe in a sentence
        </button>
      ) : (
        <div className="space-y-1.5">
          <textarea
            value={sentence}
            onChange={e => setSentence(e.target.value)}
            placeholder="e.g. got distracted by Slack and felt anxious about the deploy"
            rows={2}
            className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-700 outline-none focus:border-stone-400 resize-none"
            autoFocus
          />
          {parseResult && (
            <p className="text-[11px] text-stone-400">{parseResult}</p>
          )}
          <Button
            size="sm"
            className="w-full"
            onClick={handleParseSentence}
            disabled={!sentence.trim() || parsePending}
          >
            {parsePending ? 'Parsing...' : 'Parse with Sonnet'}
          </Button>
        </div>
      )}

      {!expanded && !sentenceMode && (
        <button
          onClick={() => setExpanded(true)}
          className="text-xs text-stone-400 hover:text-stone-600 transition-colors"
        >
          + Add a note
        </button>
      )}

      {expanded && (
        <textarea
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder="Optional. A sentence is enough."
          rows={2}
          className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-700 outline-none focus:border-stone-400 resize-none"
        />
      )}

      <Button
        size="sm"
        className="w-full"
        onClick={handleSave}
        disabled={!canSave || createMood.isPending}
      >
        {createMood.isPending ? 'Saving...' : 'Save'}
      </Button>
    </div>
  );
}

export function SessionComplete() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as SessionState | null;
  const [moodSaved, setMoodSaved] = useState(false);

  if (!state?.task) {
    navigate('/ui/focus/', { replace: true });
    return null;
  }

  const { task, distractionCounts, elapsedMinutes, status, sessionId } = state;

  // Convert the count map back to DistractionLog[] for SessionReportCard display
  const distractions = Object.entries(distractionCounts ?? {}).map(([type, count]) => ({
    type: type as DistractionType,
    count: count as number,
  }));

  function handleDone() {
    navigate('/ui/focus/', { replace: true });
  }

  return (
    <div className="flex flex-col gap-5 py-8 max-w-sm mx-auto">
      <SessionReportCard
        session={{
          ...DUMMY_FOCUS_SESSION,
          distractions,
          actualMinutes: elapsedMinutes,
          status,
        }}
        taskTitle={task.title}
        onDone={handleDone}
      />

      {!moodSaved && (
        <PostSessionMoodPrompt
          sessionId={sessionId}
          onSkip={() => setMoodSaved(true)}
        />
      )}
    </div>
  );
}

