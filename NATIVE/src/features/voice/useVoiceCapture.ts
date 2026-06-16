import { useCallback, useEffect, useRef, useState } from 'react';

import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';

import { CacheVoiceContextAPI } from '@/api/contexts';
import { processVoiceCapture } from '@/api/capture';
import { getFromSecureStore } from '@/api/utils';
import { refreshTodayTasksWidget } from '@/features/widgets/TodayTasksWidgetSync';
import { clearPendingCapture, savePendingCapture } from '@/lib/captureOutbox';
import { speakVoiceResponse } from './speakVoiceResponse';

export type CaptureStatus = 'idle' | 'starting' | 'listening' | 'sending' | 'sent' | 'failed';

interface VoiceCapture {
  status: CaptureStatus;
  interim: string;
  final: string;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
  submitText: (text: string) => void;
  retry: () => void;
}

/**
 * Owns all mic / speech-recognition logic. The trigger (a button now, Siri
 * later) only calls start(); it knows nothing about recognition internals.
 *
 * iOS note: recognition uses Apple SFSpeechRecognizer under the hood.
 *
 * submitText() is the Siri path: Siri already dictated the text, so we skip the
 * mic entirely and POST it straight through the same sendTranscript().
 */
export function useVoiceCapture(): VoiceCapture {
  const [status, setStatus] = useState<CaptureStatus>('idle');
  const [interim, setInterim] = useState('');
  const [final, setFinal] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Guard: a single capture session should POST exactly once, even if the
  // recognizer emits more than one final result. Starts true so that events
  // from a concurrent finance voice session don't trigger a task POST — only
  // reset to false inside start(), which only the task drawer calls.
  const sentRef = useRef(true);
  const startingRef = useRef(false);
  const statusRef = useRef<CaptureStatus>('idle');

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  async function sendTranscript(text: string) {
    setStatus('sending');
    try {
      await savePendingCapture('voiceTaskCapturePending', { text });
      let [defaultJobContext, storedOptions] = await Promise.all([
        getFromSecureStore('defaultJobContextSlug'),
        getFromSecureStore('jobContextOptions'),
      ]);

      if (!defaultJobContext || !storedOptions) {
        try {
          await CacheVoiceContextAPI();
          [defaultJobContext, storedOptions] = await Promise.all([
            getFromSecureStore('defaultJobContextSlug'),
            getFromSecureStore('jobContextOptions'),
          ]);
        } catch {
          // Backend can still infer context from the capture text.
        }
      }

      let jobContextOptions: string[] | undefined;
      try {
        const parsed = storedOptions ? JSON.parse(storedOptions) : null;
        if (Array.isArray(parsed)) {
          jobContextOptions = parsed.filter((value) => typeof value === 'string');
        }
      } catch {
        jobContextOptions = undefined;
      }

      const result = await processVoiceCapture({
        raw: text,
        transcript: text,
        source: 'voice',
        is_voice: true,
        ...(defaultJobContext ? { job_context: defaultJobContext } : {}),
        ...(jobContextOptions?.length ? { job_context_options: jobContextOptions } : {}),
      });
      void refreshTodayTasksWidget().catch(() => {});
      await clearPendingCapture('voiceTaskCapturePending');
      setStatus('sent');
      if (result.spoken_response) {
        speakVoiceResponse(result.spoken_response);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Send failed');
      setStatus('failed');
    }
  }

  const start = useCallback(async () => {
    if (
      startingRef.current ||
      statusRef.current === 'starting' ||
      statusRef.current === 'listening'
    ) {
      return;
    }

    startingRef.current = true;
    setStatus('starting');
    setError(null);
    setInterim('');
    setFinal('');
    sentRef.current = false;

    try {
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        setError('Speech recognition is not available. Check Siri & Dictation in Settings.');
        setStatus('failed');
        return;
      }

      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        setError(
          perm.restricted
            ? 'Speech recognition is restricted on this iPhone.'
            : 'Microphone / speech permission denied.'
        );
        setStatus('failed');
        return;
      }

      const recognizerState = await ExpoSpeechRecognitionModule.getStateAsync();
      if (recognizerState !== 'inactive') {
        setError('Speech recognition is already starting. Try again in a moment.');
        setStatus('failed');
        return;
      }

      ExpoSpeechRecognitionModule.start({
        lang: 'en-US',
        interimResults: true,
        // false => recognizer auto-stops after a pause and emits a final
        // result. Suits "say one note, it sends".
        continuous: false,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start recognition');
      setStatus('failed');
    } finally {
      startingRef.current = false;
    }
  }, []);

  const stop = useCallback(() => {
    ExpoSpeechRecognitionModule.stop();
  }, []);

  const submitText = useCallback((text: string) => {
    if (statusRef.current === 'sending') return;
    const clean = text.trim();
    if (!clean) return;
    sentRef.current = true;
    setFinal(clean);
    void sendTranscript(clean);
  }, []);

  const retry = useCallback(() => {
    const clean = final.trim();
    if (!clean || statusRef.current === 'sending') return;
    setError(null);
    void sendTranscript(clean);
  }, [final]);

  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event.results?.[0]?.transcript ?? '';
    if (event.isFinal) {
      setFinal(transcript);
      setInterim('');
      const clean = transcript.trim();
      if (clean && !sentRef.current) {
        sentRef.current = true;
        sendTranscript(clean);
      }
    } else {
      setInterim(transcript);
    }
  });

  useSpeechRecognitionEvent('start', () => {
    setStatus('listening');
  });

  useSpeechRecognitionEvent('error', (event) => {
    const message =
      event.error === 'no-speech' ? 'No speech detected. Try again.'
      : event.error === 'interrupted' ? 'Speech capture was interrupted. Try again after Siri finishes opening the app.'
      : event.message ?? event.error ?? 'Recognition error';

    setError(message);
    setStatus('failed');
  });

  useSpeechRecognitionEvent('end', () => {
    // Recognizer stopped. If we never reached a result, drop back to idle;
    // otherwise leave the sending/sent/failed status untouched.
    setStatus((s) => (s === 'starting' || s === 'listening' ? 'idle' : s));
  });

  return { status, interim, final, error, start, stop, submitText, retry };
}
