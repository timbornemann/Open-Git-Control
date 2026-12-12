import { useCallback, useLayoutEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import type { AppSettingsDto } from '@/types/appDtos';
import type { ToastMessage } from '@/types/git';
import type { GitDiagnostic } from '@/shared/git/gitDiagnostic';
import { useLanguageTranslations, type AppLanguage } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import { compactGitError, isMissingRemotePushError, shouldOfferGithubRepoRecoveryOnPushFailure } from '@/utils/gitPushRecovery';
import type { NavigateToTab } from '@/app/state/contracts';
import type { ConfirmDialogState } from '@/components/layout/layoutTypes';
import type { RunGitCommandOptions } from '@/components/layout/state/appStateShared';
import { useBareRepoRecoveryWorkflow } from './useBareRepoRecoveryWorkflow';
import { useInitialCommitRecoveryWorkflow } from './useInitialCommitRecoveryWorkflow';
import { requestRemoteTransfer } from '@/components/hosting/remoteTransferDialogState';

type WorkspaceBridge = {
  activeRepo: string | null;
  addOpenRepo: (repoPath: string) => Promise<boolean | void>;
  setActiveTab: NavigateToTab;
};

type Params = {
  workspace: WorkspaceBridge;
  settings: Pick<AppSettingsDto, 'defaultBranch' | 'language'>;
  triggerRefresh: () => void;
  setConfirmDialog: Dispatch<SetStateAction<ConfirmDialogState | null>>;
  setGitActionToast: (toast: ToastMessage) => void;
};

type RemoteSetupRecoveryParams = {
  command: string;
  options?: RunGitCommandOptions;
  failureMessage: unknown;
  gitError?: GitDiagnostic;
};

type PushWithoutOriginParams = {
  command: string;
  options?: RunGitCommandOptions;
};

export const useRemoteRecoveryWorkflow = ({ workspace, settings, triggerRefresh, setConfirmDialog, setGitActionToast }: Params) => {
  const activeRepoRef = useRef<string | null>(workspace.activeRepo);
  const { t } = useLanguageTranslations(settings.language as AppLanguage);
  const isStillActiveRepo = useCallback((repoPath: string | null) => Boolean(repoPath && activeRepoRef.current === repoPath), []);
  useLayoutEffect(() => {
    activeRepoRef.current = workspace.activeRepo;
  }, [workspace.activeRepo]);

  const { recoverBareRepoForPush } = useBareRepoRecoveryWorkflow({
    workspace,
    isStillActiveRepo,
    settings,
    triggerRefresh,
    setGitActionToast,
  });

  const { ensureInitialCommitForPush } = useInitialCommitRecoveryWorkflow({
    getActiveRepo: () => activeRepoRef.current,
    recoverBareRepoForPush,
    setActiveTab: workspace.setActiveTab,
    setConfirmDialog,
    setGitActionToast,
    language: settings.language,
  });
  const openRemoteSetupRecovery = useCallback(
    (failureMessage: unknown, gitError?: GitDiagnostic) => {
      const repoPath = activeRepoRef.current;
      if (!repoPath) return;
      setGitActionToast({
        msg: String(failureMessage instanceof Error ? failureMessage.message : failureMessage || t('ui.failures.setupRemote')),
        isError: true,
        gitError,
      });
      requestRemoteTransfer({ repoPath, mode: 'remotes' });
    },
    [setGitActionToast, t],
  );

  const requestRemoteSetupRecovery = useCallback(
    (failureMessage: unknown, gitError?: GitDiagnostic): boolean => {
      const repoAtRequest = activeRepoRef.current;
      if (!repoAtRequest) return false;
      const shortError = compactGitError(failureMessage);

      setConfirmDialog({
        variant: 'confirm',
        title: t('generated.components.layout.workflows.useremoterecoveryworkflow.remote_access_failed_9a3129df'),
        message: t('ui.useRemoteRecoveryWorkflow.gitCouldNotUseTheSelectedEndpoint'),
        contextItems: shortError ? [{ label: t('generated.components.layout.workflows.useremoterecoveryworkflow.git_error_91da27d4'), value: shortError }] : [],
        irreversible: false,
        consequences: t(
          'generated.components.layout.workflows.useremoterecoveryworkflow.the_existing_origin_will_remain_unchanged_no_remote_is_removed_automatically_29e57d81',
        ),
        confirmLabel: t('generated.components.layout.workflows.useremoterecoveryworkflow.open_recovery_options_3d3a5d62'),
        onConfirm: async () => {
          if (!isStillActiveRepo(repoAtRequest)) return;
          openRemoteSetupRecovery(failureMessage, gitError);
        },
      });
      return true;
    },
    [isStillActiveRepo, openRemoteSetupRecovery, setConfirmDialog, t],
  );

  const maybeRecoverRemoteSetup = useCallback(
    async ({ command, options, failureMessage, gitError }: RemoteSetupRecoveryParams): Promise<boolean> => {
      const repoAtStart = activeRepoRef.current;
      if (!repoAtStart) return false;
      const supportsRecovery = command === 'push' || command === 'pull' || command === 'fetch';
      if (!supportsRecovery || options?.skipGithubRecoveryOnPushFailure) return false;
      const needsSetup =
        gitError && gitError.kind !== 'unknown'
          ? gitError.kind === 'authentication' || (gitError.kind === 'configuration' && isMissingRemotePushError(gitError.output))
          : shouldOfferGithubRepoRecoveryOnPushFailure(failureMessage);
      if (!needsSetup) return false;
      return requestRemoteSetupRecovery(failureMessage, gitError);
    },
    [requestRemoteSetupRecovery],
  );

  const maybeHandlePushWithoutOrigin = useCallback(
    async ({ command, options }: PushWithoutOriginParams): Promise<boolean> => {
      const repoAtStart = activeRepoRef.current;
      if (!repoAtStart) return false;
      if (command !== 'push' || options?.skipGithubRecoveryOnPushFailure) {
        return false;
      }

      const remotesResult = await gitClient.runGitCommandForRepo(repoAtStart, 'remote');
      if (!isStillActiveRepo(repoAtStart)) return false;
      if (!remotesResult.success) {
        return false;
      }

      const remoteNames = String(remotesResult.data || '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      // Any configured remote (origin, upstream, github, ...) means the push can
      // target it, so the "create a GitHub repo because origin is missing"
      // recovery must not fire. Only offer it when there is no remote at all.
      if (remoteNames.length > 0) {
        return false;
      }

      requestRemoteTransfer({ repoPath: repoAtStart, mode: 'remotes' });
      setGitActionToast({
        msg: t('ui.useRemoteRecoveryWorkflow.noRemoteIsConfiguredAddAGit'),
        isError: false,
      });
      return true;
    },
    [isStillActiveRepo, setGitActionToast, t],
  );

  return {
    ensureInitialCommitForPush,
    maybeHandlePushWithoutOrigin,
    maybeRecoverRemoteSetup,
    recoverBareRepoForPush,
  };
};
