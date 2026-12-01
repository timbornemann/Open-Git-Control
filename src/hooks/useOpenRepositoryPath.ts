import { useCallback } from 'react';
import { useI18n } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import type { OpenRepositoryPathParamsDto } from '@/shared/ipc/contracts/git';
import { useAppToast } from './useAppToast';

export function useOpenRepositoryPath() {
  const { tr } = useI18n();
  const showToast = useAppToast();

  return useCallback(
    async (request: OpenRepositoryPathParamsDto) => {
      const fallback = tr('Der Pfad konnte nicht geöffnet werden.', 'Could not open the path.');
      try {
        const result = await gitClient.openRepositoryPath(request);
        if (!result.success) showToast(result.error || fallback, true);
      } catch (error) {
        showToast((error instanceof Error && error.message) || fallback, true);
      }
    },
    [showToast, tr],
  );
}
