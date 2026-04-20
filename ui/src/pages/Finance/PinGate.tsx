import { useState, useRef, useEffect } from 'react';
import { financeApi } from '@/api/finance.api';

interface PinGateProps {
  onUnlocked: () => void;
}

const DIGITS = 4;

function PinInput({
  digits,
  onChange,
  onKeyDown,
  inputRefs,
  disabled,
}: {
  digits: string[];
  onChange: (index: number, value: string) => void;
  onKeyDown: (index: number, e: React.KeyboardEvent) => void;
  inputRefs: React.MutableRefObject<(HTMLInputElement | null)[]>;
  disabled: boolean;
}) {
  return (
    <div className="flex gap-3">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={el => { inputRefs.current[i] = el; }}
          type="password"
          inputMode="numeric"
          maxLength={1}
          value={d}
          onChange={e => onChange(i, e.target.value)}
          onKeyDown={e => onKeyDown(i, e)}
          disabled={disabled}
          className="w-10 h-12 text-center text-lg border border-stone-300 rounded bg-white focus:outline-none focus:border-[#EA580C]"
        />
      ))}
    </div>
  );
}

export function PinGate({ onUnlocked }: PinGateProps) {
  const [mode, setMode] = useState<'loading' | 'set' | 'unlock'>('loading');
  const [digits, setDigits] = useState(Array(DIGITS).fill(''));
  const [confirmDigits, setConfirmDigits] = useState(Array(DIGITS).fill(''));
  const [confirmStep, setConfirmStep] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const confirmRefs = useRef<(HTMLInputElement | null)[]>([]);
  const confirmPinRef = useRef('');

  useEffect(() => {
    financeApi.pinStatus().then(({ has_pin }) => {
      setMode(has_pin ? 'unlock' : 'set');
    });
  }, []);

  useEffect(() => {
    if (mode === 'unlock') inputRefs.current[0]?.focus();
    if (mode === 'set' && !confirmStep) inputRefs.current[0]?.focus();
  }, [mode, confirmStep]);

  useEffect(() => {
    if (confirmStep) confirmRefs.current[0]?.focus();
  }, [confirmStep]);

  const buildHandler = (
    refDigits: string[],
    setRefDigits: (d: string[]) => void,
    refs: React.MutableRefObject<(HTMLInputElement | null)[]>,
    onComplete: (pin: string) => void,
  ) => ({
    handleChange: (index: number, value: string) => {
      if (!/^\d?$/.test(value)) return;
      const next = [...refDigits];
      next[index] = value;
      setRefDigits(next);
      if (value && index < DIGITS - 1) refs.current[index + 1]?.focus();
      if (next.join('').length === DIGITS) onComplete(next.join(''));
    },
    handleKeyDown: (index: number, e: React.KeyboardEvent) => {
      if (e.key === 'Backspace' && !refDigits[index] && index > 0) {
        refs.current[index - 1]?.focus();
      }
    },
  });

  const submitUnlock = async (pin: string) => {
    setLoading(true);
    setError('');
    try {
      await financeApi.unlockPin(pin);
      onUnlocked();
    } catch {
      setError('Incorrect PIN.');
      setDigits(Array(DIGITS).fill(''));
      inputRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  const submitSet = async (pin: string) => {
    setLoading(true);
    setError('');
    try {
      await financeApi.setPin(pin);
      setMode('unlock');
      setDigits(Array(DIGITS).fill(''));
      setConfirmDigits(Array(DIGITS).fill(''));
      setConfirmStep(false);
    } catch {
      setError('Failed to set PIN. Try again.');
      setDigits(Array(DIGITS).fill(''));
      setConfirmDigits(Array(DIGITS).fill(''));
      setConfirmStep(false);
    } finally {
      setLoading(false);
    }
  };

  const onFirstComplete = (pin: string) => {
    setConfirmStep(true);
    setConfirmDigits(Array(DIGITS).fill(''));
    confirmPinRef.current = pin;
  };

  const onConfirmComplete = (pin: string) => {
    if (pin !== confirmPinRef.current) {
      setError('PINs do not match.');
      setDigits(Array(DIGITS).fill(''));
      setConfirmDigits(Array(DIGITS).fill(''));
      setConfirmStep(false);
      confirmPinRef.current = '';
      return;
    }
    submitSet(pin);
  };

  const unlockHandlers = buildHandler(digits, setDigits, inputRefs, submitUnlock);
  const setHandlers = buildHandler(digits, setDigits, inputRefs, onFirstComplete);
  const confirmHandlers = buildHandler(confirmDigits, setConfirmDigits, confirmRefs, onConfirmComplete);

  if (mode === 'loading') {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-stone-400">Loading...</p>
      </div>
    );
  }

  if (mode === 'set') {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-6">
        <div className="bg-white border border-stone-200 rounded-lg p-6 flex flex-col items-center gap-4 max-w-xs w-full">
          <p className="text-stone-900 font-medium text-sm text-center">Set a finance PIN</p>
          <p className="text-stone-500 text-xs text-center">
            Your finance section is PIN-protected. Set a 4-digit PIN to continue.
          </p>
          {!confirmStep ? (
            <>
              <p className="text-stone-500 text-xs">Enter new PIN</p>
              <PinInput
                digits={digits}
                onChange={setHandlers.handleChange}
                onKeyDown={setHandlers.handleKeyDown}
                inputRefs={inputRefs}
                disabled={loading}
              />
            </>
          ) : (
            <>
              <p className="text-stone-500 text-xs">Confirm PIN</p>
              <PinInput
                digits={confirmDigits}
                onChange={confirmHandlers.handleChange}
                onKeyDown={confirmHandlers.handleKeyDown}
                inputRefs={confirmRefs}
                disabled={loading}
              />
            </>
          )}
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center h-full gap-6">
      <p className="text-sm text-stone-500">Enter your finance PIN</p>
      <PinInput
        digits={digits}
        onChange={unlockHandlers.handleChange}
        onKeyDown={unlockHandlers.handleKeyDown}
        inputRefs={inputRefs}
        disabled={loading}
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

