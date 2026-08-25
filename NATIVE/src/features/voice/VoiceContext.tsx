import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { NativeEventEmitter, NativeModules } from 'react-native';

import { getLoggedIn } from '@/lib/authState';

// VoiceCaptureBridge is the RCTEventEmitter injected by the config plugin.
// On non-iOS or dev environments where it's absent, both paths short-circuit.
const { VoiceCaptureBridge } = NativeModules;
const bridgeEmitter = VoiceCaptureBridge ? new NativeEventEmitter(VoiceCaptureBridge) : null;

interface VoiceContextValue {
  showVoice: boolean;
  openVoice: () => void;
  dismissVoice: () => void;
  // Text Siri dictated for a task capture, or null when the mic should be used.
  voicePrefill: string | null;
  showFinanceVoice: boolean;
  openFinanceVoice: () => void;
  dismissFinanceVoice: () => void;
  // Text Siri dictated for a finance capture, or null when the mic should be used.
  financePrefill: string | null;
}

const VoiceContext = createContext<VoiceContextValue>({
  showVoice: false,
  openVoice: () => {},
  dismissVoice: () => {},
  voicePrefill: null,
  showFinanceVoice: false,
  openFinanceVoice: () => {},
  dismissFinanceVoice: () => {},
  financePrefill: null,
});

export function VoiceProvider({ children }: { children: React.ReactNode }) {
  const [showVoice, setShowVoice] = useState(false);
  const [showFinanceVoice, setShowFinanceVoice] = useState(false);
  const [voicePrefill, setVoicePrefill] = useState<string | null>(null);
  const [financePrefill, setFinancePrefill] = useState<string | null>(null);
  const taskOpenRef = useRef(false);
  const financeOpenRef = useRef(false);

  async function triggerByMode(mode: string | null, text: string | null) {
    // Siri can fire capture while signed out (the token lingers for the
    // shortcut), but the in-app capture UI should not open over the login
    // screen. Gate it on the auth flag.
    if (!(await getLoggedIn())) return;
    const prefill = text && text.trim() ? text.trim() : null;
    if (mode === 'finance') {
      if (!financeOpenRef.current) {
        financeOpenRef.current = true;
        setFinancePrefill(prefill);
        setShowFinanceVoice(true);
      }
    } else {
      if (!taskOpenRef.current) {
        taskOpenRef.current = true;
        setVoicePrefill(prefill);
        setShowVoice(true);
      }
    }
  }

  useEffect(() => {
    // Primary path: native event with mode + (optional) Siri-dictated text.
    const sub = bridgeEmitter?.addListener(
      'voiceCaptureRequested',
      (event: { mode?: string; text?: string } | null) => {
        void triggerByMode(event?.mode ?? null, event?.text ?? null);
      },
    );

    // Backup path: check UserDefaults flag at mount for cold-start window.
    VoiceCaptureBridge?.checkAndClearFlag()
      .then((pending: { mode?: string; text?: string } | null) => {
        if (pending?.mode) void triggerByMode(pending.mode, pending.text ?? null);
      })
      .catch(() => {});

    return () => sub?.remove();
  }, []);

  const openVoice = useCallback(() => {
    if (!taskOpenRef.current) {
      taskOpenRef.current = true;
      // Manual tap always uses the mic, never a Siri prefill.
      setVoicePrefill(null);
      setShowVoice(true);
    }
  }, []);

  const dismissVoice = useCallback(() => {
    taskOpenRef.current = false;
    setVoicePrefill(null);
    setShowVoice(false);
  }, []);

  const openFinanceVoice = useCallback(() => {
    if (!financeOpenRef.current) {
      financeOpenRef.current = true;
      setFinancePrefill(null);
      setShowFinanceVoice(true);
    }
  }, []);

  const dismissFinanceVoice = useCallback(() => {
    financeOpenRef.current = false;
    setFinancePrefill(null);
    setShowFinanceVoice(false);
  }, []);

  return (
    <VoiceContext.Provider
      value={{
        showVoice,
        openVoice,
        dismissVoice,
        voicePrefill,
        showFinanceVoice,
        openFinanceVoice,
        dismissFinanceVoice,
        financePrefill,
      }}
    >
      {children}
    </VoiceContext.Provider>
  );
}

export function useVoiceContext() {
  return useContext(VoiceContext);
}
