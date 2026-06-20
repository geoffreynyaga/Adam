import { useCallback, useEffect, useRef, useState } from 'react';

import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';

import { BatchCaptureResult, BatchFinanceCaptureAPI } from '@/api/finance';
import { getFromSecureStore } from '@/api/utils';
import { clearPendingCapture, savePendingCapture } from '@/lib/captureOutbox';
import { speakVoiceResponse } from './speakVoiceResponse';

export type CaptureStatus = 'idle' | 'starting' | 'listening' | 'sending' | 'sent' | 'failed';

interface FinanceVoiceCapture {
  status: CaptureStatus;
  interim: string;
  final: string;
  error: string | null;
  result: BatchCaptureResult | null;
  speaking: boolean;
  start: () => Promise<void>;
  stop: () => void;
  reset: () => void;
  retry: () => void;
  // Siri path: Siri already dictated the text, so skip the mic and POST it
  // straight through the same sendTranscript().
  submitText: (text: string) => void;
}

// Safety auto-stop after the user goes quiet. Generous so natural pauses
// between listed money events ("200 on Uber, ... 150 on groceries") do not cut
// the session short. The user can also tap Done to stop immediately.
const SILENCE_STOP_MS = 3500;

export function useFinanceVoiceCapture(cycleId?: number): FinanceVoiceCapture {
  const [status, setStatus] = useState<CaptureStatus>('idle');
  const [interim, setInterim] = useState('');
  const [final, setFinal] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BatchCaptureResult | null>(null);
  const [speaking, setSpeaking] = useState(false);

  // Starts true — only reset to false inside start(). Prevents events from a
  // concurrent task voice session from triggering a finance POST.
  const sentRef = useRef(true);
  const startingRef = useRef(false);
  const statusRef = useRef<CaptureStatus>('idle');
  // Best transcript seen so far this session; sent on 'end' rather than on
  // isFinal so continuous mode can capture several events before submitting.
  const latestTranscript = useRef('');
  const silenceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  function clearSilenceTimer() {
    if (silenceTimer.current) {
      clearTimeout(silenceTimer.current);
      silenceTimer.current = null;
    }
  }

  // True only between start() and submit — used to ignore speech events that
  // belong to a concurrent task voice session sharing the global emitter.
  function isActiveSession() {
    return statusRef.current === 'starting' || statusRef.current === 'listening';
  }

  async function sendTranscript(text: string) {
    setStatus('sending');
    try {
      await savePendingCapture('voiceFinanceCapturePending', { text, cycleId });
      const defaultJobContext = await getFromSecureStore('defaultJobContextSlug');
      const batchResult = await BatchFinanceCaptureAPI({
        raw: text,
        source: 'voice',
        is_voice: true,
        ...(defaultJobContext ? { job_context: defaultJobContext } : {}),
        ...(cycleId ? { cycle_id: cycleId } : {}),
      });
      setResult(batchResult);
      await clearPendingCapture('voiceFinanceCapturePending');
      setStatus('sent');
      if (batchResult.spoken_response) {
        setSpeaking(true);
        await speakVoiceResponse(batchResult.spoken_response);
        setSpeaking(false);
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
    setResult(null);
    setSpeaking(false);
    latestTranscript.current = '';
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
            : 'Microphone / speech permission denied.',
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
        // Continuous so several money events spoken in one breath are captured;
        // a silence timer auto-stops after the user finishes talking.
        continuous: true,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start recognition');
      setStatus('failed');
    } finally {
      startingRef.current = false;
    }
  }, [cycleId]);

  const stop = useCallback(() => {
    clearSilenceTimer();
    ExpoSpeechRecognitionModule.stop();
  }, []);

  const submitText = useCallback(
    (text: string) => {
      if (statusRef.current === 'sending') return;
      const clean = text.trim();
      if (!clean) return;
      latestTranscript.current = clean;
      sentRef.current = true;
      setFinal(clean);
      void sendTranscript(clean);
    },
    [cycleId],
  );

  const reset = useCallback(() => {
    clearSilenceTimer();
    setStatus('idle');
    setInterim('');
    setFinal('');
    setError(null);
    setResult(null);
    setSpeaking(false);
    latestTranscript.current = '';
    sentRef.current = true;
  }, []);

  const retry = useCallback(() => {
    const clean = final.trim();
    if (!clean || statusRef.current === 'sending') return;
    setError(null);
    void sendTranscript(clean);
  }, [final, cycleId]);

  useEffect(() => clearSilenceTimer, []);

  useSpeechRecognitionEvent('result', (event) => {
    if (!isActiveSession()) return;
    const transcript = event.results?.[0]?.transcript ?? '';
    if (transcript) {
      latestTranscript.current = transcript;
    }
    if (event.isFinal) {
      setFinal(transcript);
      setInterim('');
    } else {
      setInterim(transcript);
    }
    // Restart the silence countdown on every result. When the user stops
    // talking for SILENCE_STOP_MS we stop the recognizer, which fires 'end'.
    clearSilenceTimer();
    silenceTimer.current = setTimeout(() => {
      ExpoSpeechRecognitionModule.stop();
    }, SILENCE_STOP_MS);
  });

  useSpeechRecognitionEvent('start', () => {
    if (!isActiveSession()) return;
    setStatus('listening');
  });

  useSpeechRecognitionEvent('error', (event) => {
    if (!isActiveSession()) return;
    clearSilenceTimer();
    const message =
      event.error === 'no-speech'
        ? 'No speech detected. Try again.'
        : event.error === 'interrupted'
          ? 'Speech capture was interrupted. Try again.'
          : (event.message ?? event.error ?? 'Recognition error');

    setError(message);
    setStatus('failed');
  });

  useSpeechRecognitionEvent('end', () => {
    clearSilenceTimer();
    if (!isActiveSession()) return;
    const clean = latestTranscript.current.trim();
    if (clean && !sentRef.current) {
      sentRef.current = true;
      sendTranscript(clean);
    } else {
      setStatus('idle');
    }
  });

  return { status, interim, final, error, result, speaking, start, stop, reset, retry, submitText };
}
