import * as Calendar from 'expo-calendar';
import { useEffect, useState } from 'react';

export type CalendarPermissionStatus = 'undetermined' | 'granted' | 'denied';

export function useCalendarPermission() {
  const [status, setStatus] = useState<CalendarPermissionStatus>('undetermined');

  useEffect(() => {
    Calendar.getCalendarPermissionsAsync().then((r) => {
      setStatus(r.status as CalendarPermissionStatus);
    });
  }, []);

  const request = async (): Promise<CalendarPermissionStatus> => {
    const result = await Calendar.requestCalendarPermissionsAsync();
    const s = result.status as CalendarPermissionStatus;
    setStatus(s);
    return s;
  };

  return { status, setStatus, request };
}
