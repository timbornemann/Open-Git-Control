import { useI18n } from '@/i18n';
import { useEffect, useState } from 'react';
import { peekResource } from '@/data/clientCache';
import { appClient } from '@/services/appClient';
import type { UserNotesStatusDto } from '@/shared/userNotes';

const unavailableStatus = Symbol('unavailableStatus');

export function useUserNotesStatus() {
  const { t } = useI18n();
  const [status, setStatus] = useState<UserNotesStatusDto | typeof unavailableStatus | null>(
    () => peekResource<UserNotesStatusDto>('app', 'getUserNotesStatus') || null,
  );
  useEffect(() => {
    if (!appClient.isAvailable()) return;
    let active = true;
    let receivedEvent = false;
    const unsubscribe = appClient.onUserNotesChanged((next) => {
      receivedEvent = true;
      if (active) setStatus(next);
    });
    void appClient
      .getUserNotesStatus()
      .then((next) => {
        if (active && !receivedEvent) setStatus(next);
      })
      .catch(() => {
        if (active && !receivedEvent) setStatus(unavailableStatus);
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  return status === unavailableStatus ? { state: 'error' as const, notes: [], lastCheckedAt: null, error: t('ui.failures.notesRead') } : status;
}
