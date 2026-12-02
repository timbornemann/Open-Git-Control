import { formatTranslated } from '@/shared/formatTranslated';
import { useCallback } from 'react';
import { useLanguageTranslations, type AppLanguage } from '@/i18n';
import { parseRemoteBranchRef } from '@/utils/gitParsing';
import type { RunGitCommandOptions } from '@/components/layout/state/appStateShared';
import { gitWorkflowCommands } from './gitWorkflowCommands';

type Toast = { msg: string; isError: boolean };

type RunGitCommand = (args: string[], successMsg: string, actionLabel?: string, options?: RunGitCommandOptions) => Promise<boolean>;

type Params = {
  activeRepo: string | null;
  currentBranch: string;
  runGitCommand: RunGitCommand;
  setGitActionToast: (toast: Toast) => void;
  language: AppLanguage;
};

export const useBranchTrackingWorkflow = ({ activeRepo, currentBranch, runGitCommand, setGitActionToast, language }: Params) => {
  const { t, tr } = useLanguageTranslations(language);

  const handleSetUpstreamForCurrentBranch = useCallback(async () => {
    if (!activeRepo || !currentBranch) return;

    const setTracking = await runGitCommand(
      gitWorkflowCommands.setUpstreamForBranch(currentBranch),
      formatTranslated(tr, 'Tracking gesetzt: {0} -> origin/{0}', 'Tracking set: {0} -> origin/{0}', currentBranch),
    );

    if (!setTracking) {
      await runGitCommand(
        gitWorkflowCommands.pushBranchWithUpstream(currentBranch),
        formatTranslated(tr, 'Branch {0} mit Upstream gepusht.', 'Pushed branch {0} with upstream.', currentBranch),
      );
    }
  }, [activeRepo, currentBranch, runGitCommand, tr]);

  const handleCheckoutRemoteBranch = useCallback(
    async (remoteBranchName: string) => {
      const normalized = (remoteBranchName || '').trim();
      if (!normalized) return;

      const parsed = parseRemoteBranchRef(normalized);
      if (!parsed) {
        setGitActionToast({
          msg: t('generated.components.layout.useappstate.invalid_remote_branch_3042f288'),
          isError: true,
        });
        return;
      }

      const { remoteRef, localBranchName } = parsed;
      const createdTrackingBranch = await runGitCommand(
        gitWorkflowCommands.checkoutRemoteTrackingBranch(remoteRef),
        formatTranslated(tr, 'Branch {0} aus {1} ausgecheckt.', 'Checked out branch {0} from {1}.', localBranchName, remoteRef),
      );

      if (createdTrackingBranch) return;

      await runGitCommand(
        gitWorkflowCommands.checkoutBranch(localBranchName),
        formatTranslated(tr, 'Branch {0} ausgecheckt.', 'Checked out branch {0}.', localBranchName),
      );
    },
    [runGitCommand, setGitActionToast, t, tr],
  );

  return {
    handleCheckoutRemoteBranch,
    handleSetUpstreamForCurrentBranch,
  };
};
