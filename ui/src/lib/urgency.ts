import type { UrgencyLevel } from '@/types';
import { daysFromNow } from './datetime';

export function getUrgencyLevel(deadline?: string): UrgencyLevel {
  if (!deadline) return 'normal';
  const days = daysFromNow(deadline);
  if (days < -3) return 'critical';
  if (days < 0) return 'overdue';
  if (days === 0) return 'due-today';
  if (days <= 2) return 'urgent';
  if (days <= 5) return 'soon';
  return 'normal';
}
