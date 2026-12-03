import { useCachedResult } from '@/data/resourceHooks';
import { resourceKey, withReadPriority } from '@/data/clientCache';
import { readCurrentResource } from '@/data/readCurrentResource';
import type { IpcResult } from '@/types/ipc';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { GitSubmoduleInfo } from '@/types/git';
import { useLanguageTranslations, type AppLanguage } from '@/i18n';
import { parseGitSubmoduleStatus } from '@/utils/gitParsing';
import { gitClient } from '@/services/gitClient';
import { gitErrorToast } from '@/utils/gitErrorToast';
import type { GitActionToast } from './repositoryDomainTypes';
import type { RunGitCommandOptions } from '@/app/state/contracts';

type Params = {
  activeRepo: string | null;
  refreshTrigger: number;
  language: AppLanguage;
  setGitActionToast: (toast: GitActionToast) => void;
  runGitCommand: (args: string[], successMsg: string, actionLabel?: string, options?: RunGitCommandOptions) => Promise<boolean>;
};

export const useRepositorySubmodules = ({ activeRepo, refreshTrigger, language, setGitActionToast, runGitCommand }: Params) => {
  const [loadedSubmodules, setSubmodules] = useState<GitSubmoduleInfo[]>([]);
  const cached = useCachedResult<IpcResult<string>>(resourceKey('git', 'runGitCommandForRepo', [activeRepo, 'submoduleStatus']));
  const submodules = useMemo(() => (cached.data?.success ? parseGitSubmoduleStatus(cached.data.data) : loadedSubmodules), [cached.data, loadedSubmodules]);
  const activeRepoRef = useRef(activeRepo);
  activeRepoRef.current = activeRepo;
  const { t } = useLanguageTranslations(language);

  useLayoutEffect(() => {
    setSubmodules([]);
  }, [activeRepo]);

  useEffect(() => {
    let cancelled = false;
    const fetchSubmodules = async () => {
      if (!activeRepo || !gitClient.isAvailable()) {
        setSubmodules([]);
        return;
      }

      try {
        const response = await readCurrentResource(
          () => withReadPriority(() => gitClient.runGitCommandForRepo(activeRepo, 'submoduleStatus'), 'repository'),
          () => !cancelled && activeRepoRef.current === activeRepo,
        );
        if (!response) return;
        if (!response.success) {
          setSubmodules([]);
          setGitActionToast(gitErrorToast(response, t('generated.components.layout.hooks.userepositorydomain.could_not_load_submodules_a1b2c3d4')));
          return;
        }

        const parsed = parseGitSubmoduleStatus(String(response.data || '')).map((item) => ({
          path: item.path,
          commit: item.commit,
          stateCode: item.stateCode,
          isDirty: item.isDirty,
          summary: item.summary,
        }));
        setSubmodules(parsed);
      } catch (error: unknown) {
        if (cancelled) return;
        setSubmodules([]);
        setGitActionToast({
          msg: error instanceof Error ? error.message : t('generated.components.layout.hooks.userepositorydomain.could_not_load_submodules_a1b2c3d4'),
          isError: true,
        });
      }
    };

    fetchSubmodules();
    return () => {
      cancelled = true;
    };
  }, [activeRepo, refreshTrigger, setGitActionToast, t]);

  const handleSubmoduleInitUpdate = async () => {
    if (!activeRepo) return;
    await runGitCommand(
      gitClient.buildSubmoduleUpdateInitRecursiveArgs(),
      t('generated.components.layout.hooks.userepositorydomain.submodules_initialized_updated_76af1313'),
      undefined,
      { expectedRepoPath: activeRepo },
    );
  };

  const handleSubmoduleSync = async () => {
    if (!activeRepo) return;
    await runGitCommand(
      gitClient.buildSubmoduleSyncRecursiveArgs(),
      t('generated.components.layout.hooks.userepositorydomain.submodule_urls_synchronized_7dfc04ea'),
      undefined,
      { expectedRepoPath: activeRepo },
    );
  };

  const handleOpenSubmodule = async (submodulePath: string) => {
    const repoAtStart = activeRepo;
    if (!repoAtStart || !gitClient.isAvailable()) return;
    const fallback = t('generated.components.layout.hooks.userepositorydomain.could_not_open_submodule_39e4c0fb');
    try {
      const result = await gitClient.openSubmodule(submodulePath, repoAtStart);
      if (!result.success) throw new Error(result.error || fallback);
    } catch (error) {
      if (activeRepoRef.current !== repoAtStart) return;
      setGitActionToast({
        msg: (error instanceof Error && error.message) || fallback,
        isError: true,
      });
    }
  };

  return {
    submodules,
    handleSubmoduleInitUpdate,
    handleSubmoduleSync,
    handleOpenSubmodule,
  };
};
