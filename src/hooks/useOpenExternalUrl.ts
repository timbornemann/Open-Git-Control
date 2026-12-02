import { useCallback } from 'react';
import { useI18n } from '@/i18n';
import { appClient } from '@/services/appClient';
import { ipcActionError } from '@/utils/ipcActionError';
import { useAppToast } from './useAppToast';

export function useOpenExternalUrl() {
  const { t } = useI18n();
  const showToast = useAppToast();

  return useCallback(
    async (url: string) => {
      const error = await ipcActionError(() => appClient.openExternalUrl(url), t('ui.useOpenExternalUrl.couldNotOpenTheLink'));
      if (error) showToast(error, true);
    },
    [showToast, t],
  );
}
