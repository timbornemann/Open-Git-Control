import { useCallback } from 'react';
import { useI18n } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import type { OpenRepositoryPathParamsDto } from '@/shared/ipc/contracts/git';
import { ipcActionError } from '@/utils/ipcActionError';
import { useAppToast } from './useAppToast';

export function useOpenRepositoryPath() {
  const { tr } = useI18n();
  const showToast = useAppToast();

  return useCallback(
    async (request: OpenRepositoryPathParamsDto) => {
      const error = await ipcActionError(() => gitClient.openRepositoryPath(request), tr('Der Pfad konnte nicht geöffnet werden.', 'Could not open the path.'));
      if (error) showToast(error, true);
    },
    [showToast, tr],
  );
}
