import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { NativeEventEmitter, NativeModules } from 'react-native';

// VoiceCaptureBridge is the RCTEventEmitter injected by the config plugin.
// On non-iOS or dev environments where it's absent, both paths short-circuit.
const { VoiceCaptureBridge } = NativeModules;
const bridgeEmitter = VoiceCaptureBridge ? new NativeEventEmitter(VoiceCaptureBridge) : null;

interface VoiceContextValue {
  showVoice: boolean;
  dismissVoice: () => void;
  showFinanceVoice: boolean;
  openFinanceVoice: () => void;
  dismissFinanceVoice: () => void;
}

const VoiceContext = createContext<VoiceContextValue>({
  showVoice: false,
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

  function triggerByMode(mode: string | null) {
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
        triggerByMode(event?.mode ?? null);
      },
    );

    // Backup path: check UserDefaults flag at mount for cold-start window.
    VoiceCaptureBridge?.checkAndClearFlag()
      .then((mode: string | null) => {
        if (mode) triggerByMode(mode);
      })
      .catch(() => {});

    return () => sub?.remove();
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
      value={{ showVoice, dismissVoice, showFinanceVoice, openFinanceVoice, dismissFinanceVoice }}
    >
      {children}
    </VoiceContext.Provider>
  );
}

export function useVoiceContext() {
  return useContext(VoiceContext);
}
