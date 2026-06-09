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
  showFinanceVoice: boolean;
  openFinanceVoice: () => void;
  dismissFinanceVoice: () => void;
}

const VoiceContext = createContext<VoiceContextValue>({
  showVoice: false,
  openVoice: () => {},
  dismissVoice: () => {},
  showFinanceVoice: false,
  openFinanceVoice: () => {},
  dismissFinanceVoice: () => {},
});

export function VoiceProvider({ children }: { children: React.ReactNode }) {
  const [showVoice, setShowVoice] = useState(false);
  const [showFinanceVoice, setShowFinanceVoice] = useState(false);
  const taskOpenRef = useRef(false);
  const financeOpenRef = useRef(false);

  async function triggerByMode(mode: string | null) {
    // Siri can fire capture while signed out (the token lingers for the
    // shortcut), but the in-app capture UI should not open over the login
    // screen. Gate it on the auth flag.
    if (!(await getLoggedIn())) return;
    if (mode === 'finance') {
      if (!financeOpenRef.current) {
        financeOpenRef.current = true;
        setShowFinanceVoice(true);
      }
    } else {
      if (!taskOpenRef.current) {
        taskOpenRef.current = true;
        setShowVoice(true);
      }
    }
  }

  useEffect(() => {
    // Primary path: native event with mode field from VoiceCaptureBridge.
    const sub = bridgeEmitter?.addListener(
      'voiceCaptureRequested',
      (event: { mode?: string } | null) => {
        void triggerByMode(event?.mode ?? null);
      },
    );

    // Backup path: check UserDefaults flag at mount for cold-start window.
    VoiceCaptureBridge?.checkAndClearFlag()
      .then((mode: string | null) => {
        if (mode) void triggerByMode(mode);
      })
      .catch(() => {});

    return () => sub?.remove();
  }, []);

  const openVoice = useCallback(() => {
    if (!taskOpenRef.current) {
      taskOpenRef.current = true;
      setShowVoice(true);
    }
  }, []);

  const dismissVoice = useCallback(() => {
    taskOpenRef.current = false;
    setShowVoice(false);
  }, []);

  const openFinanceVoice = useCallback(() => {
    if (!financeOpenRef.current) {
      financeOpenRef.current = true;
      setShowFinanceVoice(true);
    }
  }, []);

  const dismissFinanceVoice = useCallback(() => {
    financeOpenRef.current = false;
    setShowFinanceVoice(false);
  }, []);

  return (
    <VoiceContext.Provider
      value={{ showVoice, openVoice, dismissVoice, showFinanceVoice, openFinanceVoice, dismissFinanceVoice }}
    >
      {children}
    </VoiceContext.Provider>
  );
}

export function useVoiceContext() {
  return useContext(VoiceContext);
}
