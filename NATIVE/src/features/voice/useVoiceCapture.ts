import { useCallback, useRef, useState } from 'react';

import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';

import { getFromSecureStore } from '@/api/utils';

// ─── Config ────────────────────────────────────────────────────────────────
// Base URL comes from the env var so we never hardcode it. Set
// EXPO_PUBLIC_API_URL in NATIVE/.env (see notes). The transcript is POSTed to
// API_BASE + CAPTURE_PATH. Change CAPTURE_PATH to your real DRF route.
const API_BASE = process.env.EXPO_PUBLIC_API_URL;
const CAPTURE_PATH = '/api/intelligence/capture/';

export type CaptureStatus = 'idle' | 'listening' | 'sending' | 'sent' | 'failed';

interface VoiceCapture {
  status: CaptureStatus;
  interim: string;
  final: string;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
}

/**
 * Owns all mic / speech-recognition logic. The trigger (a button now, Siri
 * later) only calls start(); it knows nothing about recognition internals.
 *
 * iOS note: recognition uses Apple SFSpeechRecognizer under the hood.
 */
export function useVoiceCapture(): VoiceCapture {
  const [status, setStatus] = useState<CaptureStatus>('idle');
  const [interim, setInterim] = useState('');
  const [final, setFinal] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Guard: a single capture session should POST exactly once, even if the
  // recognizer emits more than one final result.
  const sentRef = useRef(false);

  async function sendTranscript(text: string) {
    if (!API_BASE) {
      setError('EXPO_PUBLIC_API_URL is not set');
      setStatus('failed');
      return;
    }
    setStatus('sending');
    try {
      const token = await getFromSecureStore('userToken');
      const res = await fetch(`${API_BASE}${CAPTURE_PATH}`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Token ${token}` } : {}),
        },
        body: JSON.stringify({ transcript: text, source: 'voice' }),
      });
      if (!res.ok) throw new Error(`POST failed (${res.status})`);
      setStatus('sent');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Send failed');
      setStatus('failed');
    }
  }

  const start = useCallback(async () => {
    setError(null);
    setInterim('');
    setFinal('');
    sentRef.current = false;

    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted) {
      setError('Microphone / speech permission denied');
      setStatus('failed');
      return;
    }

    try {
      ExpoSpeechRecognitionModule.start({
        lang: 'en-US',
        interimResults: true,
        // false => recognizer auto-stops after a pause and emits a final
        // result. Suits "say one note, it sends".
        continuous: false,
      });
      setStatus('listening');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start recognition');
      setStatus('failed');
    }
  }, []);

  const stop = useCallback(() => {
    ExpoSpeechRecognitionModule.stop();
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

  useSpeechRecognitionEvent('error', (event) => {
    setError(event.message ?? event.error ?? 'Recognition error');
    setStatus('failed');
  });

  useSpeechRecognitionEvent('end', () => {
    // Recognizer stopped. If we never reached a result, drop back to idle;
    // otherwise leave the sending/sent/failed status untouched.
    setStatus((s) => (s === 'listening' ? 'idle' : s));
  });

  return { status, interim, final, error, start, stop };
}
