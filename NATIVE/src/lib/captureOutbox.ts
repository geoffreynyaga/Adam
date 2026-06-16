import { deleteFromSecureStore, getFromSecureStore, saveToSecureStore, TSecureStoreKey } from '@/api/utils';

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
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function loadCaptureOutbox<TPayload>(
  key: TSecureStoreKey,
): Promise<CaptureOutboxItem<TPayload>[]> {
  try {
    const raw = await getFromSecureStore(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveCaptureOutbox<TPayload>(
  key: TSecureStoreKey,
  items: CaptureOutboxItem<TPayload>[],
): Promise<void> {
  if (items.length > 0) {
    await saveToSecureStore(key, JSON.stringify(items));
  } else {
    await deleteFromSecureStore(key);
  }
}

export async function savePendingCapture<TPayload>(
  key: TSecureStoreKey,
  payload: TPayload,
): Promise<void> {
  await saveToSecureStore(key, JSON.stringify(payload));
}

export async function clearPendingCapture(key: TSecureStoreKey): Promise<void> {
  await deleteFromSecureStore(key);
}
