import { useCallback, useRef } from 'react';
import type { CatalogTranslateFn } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import { gitErrorToast } from '@/utils/gitErrorToast';
import { GitIpcError } from '@/services/gitIpcError';
import type { ToastMessage } from '@/types/git';
import type { FileEntry } from '@/utils/gitParsing';
import type { FileSection } from './types';

type Params = {
  repoPath: string | null;
  setToast: (msg: ToastMessage | null) => void;
  t: CatalogTranslateFn;
  onRepoChanged?: () => void;
  refresh: () => Promise<void>;
};

export const useIgnoreRule = ({ repoPath, setToast, t, onRepoChanged, refresh }: Params) => {
  const activeRepoRef = useRef(repoPath);
  activeRepoRef.current = repoPath;

  return useCallback(
    async (entry: FileEntry, section: FileSection, pattern: string) => {
      if (!gitClient.isAvailable()) return;
      // Pin the whole operation to the repository that was active when the rule
      // was requested. Both the .gitignore write and the follow-up unstage are
      // repo-scoped so that a concurrent repository switch cannot apply the
      // .gitignore change to one repo and the unstage to another.
      const repoAtStart = repoPath;
      if (!repoAtStart) return;
      const normalizedPattern = pattern;
      if (!normalizedPattern.trim()) return;
      try {
        const removesStagedAddition = section === 'staged' && entry.x === 'A';
        const head = removesStagedAddition ? await gitClient.getRepositoryHead(repoAtStart) : null;
        if (head && !head.success) throw new GitIpcError(head);
        if (activeRepoRef.current !== repoAtStart) return;
        const result = await gitClient.addIgnoreRule(normalizedPattern, repoAtStart);
        if (!result.success) {
          setToast(gitErrorToast(result, t('generated.components.staging_area.usefileoperations.could_not_update_gitignore_074773f8')));
          return;
        }
        if (head?.success) {
          const unstageResult =
            head.data.kind === 'unborn'
              ? await gitClient.runGitCommandForRepo(repoAtStart, 'rm', '--cached', '-f', '--', entry.path)
              : await gitClient.runGitCommandForRepo(repoAtStart, 'reset', 'HEAD', '--', entry.path);
          if (!unstageResult.success) {
            throw new GitIpcError(unstageResult, t('generated.components.layout.cloneprogressmodal.error_7d62310f'));
          }
        }
        if (activeRepoRef.current !== repoAtStart) return;
        setToast({
          msg: result.added
            ? t('ui.useIgnoreRule.addedIgnoreRuleNormalizedPattern', { normalizedPattern })
            : t('ui.useIgnoreRule.ruleAlreadyExistsNormalizedPattern', { normalizedPattern }),
          isError: false,
        });
        if (onRepoChanged) onRepoChanged();
        await refresh();
      } catch (e: any) {
        if (activeRepoRef.current !== repoAtStart) return;
        setToast({
          msg: e.message || t('generated.components.staging_area.usefileoperations.could_not_update_gitignore_074773f8'),
          isError: true,
          gitError: e instanceof GitIpcError ? e.gitError : undefined,
        });
      }
    },
    [repoPath, setToast, onRepoChanged, refresh, t],
  );
};
