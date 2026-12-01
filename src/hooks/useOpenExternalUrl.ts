import { useCallback } from 'react';
import { useI18n } from '@/i18n';
import { appClient } from '@/services/appClient';
import { ipcActionError } from '@/utils/ipcActionError';
import { useAppToast } from './useAppToast';

export function useOpenExternalUrl() {
  const { tr } = useI18n();
  const showToast = useAppToast();

  return useCallback(
    async (url: string) => {
      const error = await ipcActionError(() => appClient.openExternalUrl(url), tr('Der Link konnte nicht geöffnet werden.', 'Could not open the link.'));
      if (error) showToast(error, true);
    },
    [showToast, tr],
  );
}
