import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '@/i18n';
import { aiClient } from '@/services/aiClient';
import type { NotificationMessage } from '@/types/notifications';

export type CommitMessageSource = 'notes' | 'staged';

export function useAiMessageGeneration(repoPath: string | null, setToast: (message: NotificationMessage | null) => void) {
  const { t } = useI18n();
  const [source, setSource] = useState<CommitMessageSource | null>(null);
  const scope = useRef<{ repoPath: string | null; pending: boolean } | null>(null);
  useLayoutEffect(() => {
    scope.current = { repoPath, pending: false };
    setSource(null);
    return () => {
      scope.current = null;
    };
  }, [repoPath]);

  const generateCommitMessage = useCallback(
    async (from: CommitMessageSource, hint: string) => {
      const active = scope.current;
      if (!active || active.pending || !repoPath || active.repoPath !== repoPath || !aiClient.isAvailable()) return null;
      const notes = hint.trim();
      if (from === 'notes' && !notes) return null;
      active.pending = true;
      setSource(from);
      try {
        const result =
          from === 'staged' ? await aiClient.generateCommitMessageFromStaged({ repoPath, notes }) : await aiClient.generateCommitMessage({ notes });
        if (scope.current !== active) return null;
        if (!result.success) throw new Error(result.error);
        return result.data;
      } catch (error) {
        if (scope.current === active)
          setToast({
            msg: (error instanceof Error && error.message) || t('generated.components.staging_area.useaicommit.could_not_create_ai_commit_message_ee54707d'),
            isError: true,
          });
        return null;
      } finally {
        if (scope.current === active) {
          active.pending = false;
          setSource(null);
        }
      }
    },
    [repoPath, setToast, t],
  );
  return { generateCommitMessage, isAiMessageGenerating: source !== null, isGeneratingFromNotes: source === 'notes' };
}
