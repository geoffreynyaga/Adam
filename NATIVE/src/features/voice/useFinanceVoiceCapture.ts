import { useCallback, useEffect, useRef, useState } from 'react';

import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';

import { BatchCaptureResult, BatchFinanceCaptureAPI } from '@/api/finance';
import { getFromSecureStore } from '@/api/utils';
import { speakVoiceResponse } from './speakVoiceResponse';

export type CaptureStatus = 'idle' | 'starting' | 'listening' | 'sending' | 'sent' | 'failed';

interface FinanceVoiceCapture {
  status: CaptureStatus;
  interim: string;
  final: string;
  error: string | null;
  result: BatchCaptureResult | null;
  start: () => Promise<void>;
  stop: () => void;
  reset: () => void;
}

export function useFinanceVoiceCapture(cycleId?: number): FinanceVoiceCapture {
  const [status, setStatus] = useState<CaptureStatus>('idle');
  const [interim, setInterim] = useState('');
  const [final, setFinal] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BatchCaptureResult | null>(null);

  // Starts true — only reset to false inside start(). Prevents events from a
  // concurrent task voice session from triggering a finance POST.
  const sentRef = useRef(true);
  const startingRef = useRef(false);
  const statusRef = useRef<CaptureStatus>('idle');

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  async function sendTranscript(text: string) {
    setStatus('sending');
    try {
      const defaultJobContext = await getFromSecureStore('defaultJobContextSlug');
      const batchResult = await BatchFinanceCaptureAPI({
        raw: text,
        source: 'voice',
        is_voice: true,
        ...(defaultJobContext ? { job_context: defaultJobContext } : {}),
        ...(cycleId ? { cycle_id: cycleId } : {}),
      });
      setResult(batchResult);
      setStatus('sent');
      if (batchResult.spoken_response) {
        speakVoiceResponse(batchResult.spoken_response);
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
        continuous: false,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start recognition');
      setStatus('failed');
    } finally {
      startingRef.current = false;
    }
  }, [cycleId]);

  const stop = useCallback(() => {
    ExpoSpeechRecognitionModule.stop();
  }, []);

  const reset = useCallback(() => {
    setStatus('idle');
    setInterim('');
    setFinal('');
    setError(null);
    setResult(null);
    sentRef.current = true;
  }, []);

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
      event.error === 'no-speech'
        ? 'No speech detected. Try again.'
        : event.error === 'interrupted'
          ? 'Speech capture was interrupted. Try again.'
          : (event.message ?? event.error ?? 'Recognition error');

    setError(message);
    setStatus('failed');
  });

  useSpeechRecognitionEvent('end', () => {
    setStatus((s) => (s === 'starting' || s === 'listening' ? 'idle' : s));
  });

  return { status, interim, final, error, result, start, stop, reset };
}
