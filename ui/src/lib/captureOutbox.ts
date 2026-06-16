export type CaptureOutboxStatus = 'processing' | 'failed';

export interface CaptureOutboxItem<TPayload> {
  id: string;
  raw: string;
  payload: TPayload;
  status: CaptureOutboxStatus;
  createdAt: string;
  error?: string;
}

export function makeCaptureOutboxId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function loadCaptureOutbox<TPayload>(key: string): CaptureOutboxItem<TPayload>[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCaptureOutbox<TPayload>(
  key: string,
  items: CaptureOutboxItem<TPayload>[],
) {
  try {
    if (items.length > 0) {
      localStorage.setItem(key, JSON.stringify(items));
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // localStorage can be unavailable or full. The in-memory state still works.
  }
}
