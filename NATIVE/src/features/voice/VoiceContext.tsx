import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { NativeEventEmitter, NativeModules } from 'react-native';

// VoiceCaptureBridge is the RCTEventEmitter injected by the config plugin.
// On non-iOS or dev environments where it's absent, both paths short-circuit.
const { VoiceCaptureBridge } = NativeModules;
const bridgeEmitter = VoiceCaptureBridge ? new NativeEventEmitter(VoiceCaptureBridge) : null;

interface VoiceContextValue {
  showVoice: boolean;
  dismissVoice: () => void;
}

const VoiceContext = createContext<VoiceContextValue>({
  showVoice: false,
  dismissVoice: () => {},
});

export function VoiceProvider({ children }: { children: React.ReactNode }) {
  const [showVoice, setShowVoice] = useState(false);
  const openRef = useRef(false);

  function trigger() {
    if (!openRef.current) {
      openRef.current = true;
      setShowVoice(true);
    }
  }

  useEffect(() => {
    // Primary path: native event emitted by VoiceCaptureBridge when
    // NSNotification fires from inside StartVoiceNoteIntent.perform().
    // Covers warm starts and normal cold starts.
    const sub = bridgeEmitter?.addListener('voiceCaptureRequested', () => {
      console.log('[VoiceContext] voiceCaptureRequested event received');
      trigger();
    });

    // Backup path: check the UserDefaults flag at mount. Covers the cold-start
    // window where NSNotification fires before JS is ready to observe it.
    VoiceCaptureBridge?.checkAndClearFlag()
      .then((pending: boolean) => { if (pending) trigger(); })
      .catch(() => {});

    return () => sub?.remove();
  }, []);

  const dismissVoice = useCallback(() => {
    openRef.current = false;
    setShowVoice(false);
  }, []);

  return (
    <VoiceContext.Provider value={{ showVoice, dismissVoice }}>
      {children}
    </VoiceContext.Provider>
  );
}

export function useVoiceContext() {
  return useContext(VoiceContext);
}
