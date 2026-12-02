import { useCallback } from 'react';
import { useI18n } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import type { OpenRepositoryPathParamsDto } from '@/shared/ipc/contracts/git';
import { ipcActionError } from '@/utils/ipcActionError';
import { useAppToast } from './useAppToast';

export function useOpenRepositoryPath() {
  const { t } = useI18n();
  const showToast = useAppToast();

  return useCallback(
    async (request: OpenRepositoryPathParamsDto) => {
      const error = await ipcActionError(() => gitClient.openRepositoryPath(request), t('ui.useOpenRepositoryPath.couldNotOpenThePath'));
      if (error) showToast(error, true);
    },
    [showToast, t],
  );
}
