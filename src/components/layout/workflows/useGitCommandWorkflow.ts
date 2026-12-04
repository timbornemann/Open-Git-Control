import { localizeError } from '@/shared/utilityMessages';
import { useCallback, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { AppSettingsDto } from '@/types/appDtos';
import type { GitCommandNameDto } from '@/types/gitDtos';
import type { IpcErrorResult } from '@/types/ipc';
import type { ToastMessage } from '@/types/git';
import { gitErrorToast } from '@/utils/gitErrorToast';
import { useLanguageTranslations, type AppLanguage } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import { appClient } from '@/services/appClient';
import { isMergeInProgressError, isCherryPickInProgressError, resolveConflictPathAfterGitFailure } from '@/utils/gitParsing';
import { isMissingUpstreamPushError, isNoLocalCommitPushError } from '@/utils/gitPushRecovery';
import { parseGitHubPushProtectionFailure } from '@/utils/githubPushProtection';
import type { NavigateToTab } from '@/app/state/contracts';
import type { ConfirmDialogState } from '@/components/layout/layoutTypes';
import { type RunGitCommandOptions } from '@/components/layout/state/appStateShared';
import { useGitCommandGuardWorkflow } from './useGitCommandGuardWorkflow';
import { useGitSyncRecoveryWorkflow, type GitCommandRunner } from './useGitSyncRecoveryWorkflow';
import { useRemoteRecoveryWorkflow } from './useRemoteRecoveryWorkflow';
import { requestRemoteTransfer } from '@/components/hosting/remoteTransferDialogState';
import { awaitPullTransfer, pullIntentFromArguments } from '@/components/hosting/awaitPullTransfer';
import { executeGuidedBranchChange, guidedBranchTarget } from './executeGuidedBranchChange';
import { prepareForcePushCommand } from './prepareForcePushCommand';

const needsCommitIdentity = (args: string[]) => args[0] === 'commit' || (args[0] === 'mergeIntoBranch' && ['default', 'noFf'].includes(args[3]));
const matchesExpectedRepository = (repo: string, options?: RunGitCommandOptions) => !options?.expectedRepoPath || repo === options.expectedRepoPath;

type WorkspaceBridge = {
  activeRepo: string | null;
  addOpenRepo: (repoPath: string) => Promise<boolean | void>;
  setActiveTab: NavigateToTab;
};

type Params = {
  workspace: WorkspaceBridge;
  settings: Pick<AppSettingsDto, 'confirmDangerousOps' | 'defaultBranch' | 'language' | 'secretScanBeforePushEnabled'>;
  onUpdateSettings: (partial: Partial<AppSettingsDto>) => Promise<void>;
  triggerRefresh: () => void;
  setConfirmDialog: Dispatch<SetStateAction<ConfirmDialogState | null>>;
  setGitActionToast: (toast: ToastMessage) => void;
  setConflictResolverPath: (path: string) => void;
};

export const useGitCommandWorkflow = ({
  workspace,
  settings,
  onUpdateSettings,
  triggerRefresh,
  setConfirmDialog,
  setGitActionToast,
  setConflictResolverPath,
}: Params) => {
  const [isGitActionRunning, setIsGitActionRunning] = useState(false);
  const [activeGitActionLabel, setActiveGitActionLabel] = useState<string | null>(null);
  const [activeGitCommand, setActiveGitCommand] = useState<string | null>(null);
  const isGitActionRunningRef = useRef(false);
  const activeGitWorkflowRunRef = useRef<number | null>(null);
  const nextGitWorkflowRunIdRef = useRef(0);
  const runGitCommandRef = useRef<GitCommandRunner | null>(null);
  const activeRepoRef = useRef<string | null>(workspace.activeRepo);
  const pullAbort = useRef(new AbortController());

  useLayoutEffect(() => {
    activeRepoRef.current = workspace.activeRepo;
    activeGitWorkflowRunRef.current = null;
    isGitActionRunningRef.current = false;
    setIsGitActionRunning(false);
    setActiveGitCommand(null);
    setActiveGitActionLabel(null);
    const controller = new AbortController();
    pullAbort.current = controller;
    return () => controller.abort();
  }, [workspace.activeRepo]);

  const { t } = useLanguageTranslations(settings.language as AppLanguage);

  const { ensureInitialCommitForPush, maybeHandlePushWithoutOrigin, maybeRecoverRemoteSetup, requestInitialCommitConfirmationIfNeeded } =
    useRemoteRecoveryWorkflow({
      workspace,
      settings,
      triggerRefresh,
      setConfirmDialog,
      setGitActionToast,
    });

  const { maybeHandleSyncMismatchFailure, runRemoteAheadQuickFix } = useGitSyncRecoveryWorkflow({
    runGitCommandRef,
    setActiveTab: workspace.setActiveTab,
    setConfirmDialog,
    setGitActionToast,
    language: settings.language,
  });

  const { runGitCommandGuards } = useGitCommandGuardWorkflow({
    activeRepoRef,
    runGitCommandRef,
    runRemoteAheadQuickFix,
    settings,
    onUpdateSettings,
    setConfirmDialog,
    setGitActionToast,
  });

  const runGitCommand = useCallback(
    async (args: string[], successMsg: string, actionLabel?: string, options?: RunGitCommandOptions, internalContinuation = false): Promise<boolean> => {
      if (!gitClient.isAvailable() || !workspace.activeRepo || args.length === 0) return false;
      if (!matchesExpectedRepository(workspace.activeRepo, options)) return false;
      if (!internalContinuation && (activeGitWorkflowRunRef.current !== null || isGitActionRunningRef.current)) return false;
      const repoAtStart = options?.expectedRepoPath || workspace.activeRepo;
      options = { ...options, expectedRepoPath: repoAtStart };
      const workflowRunId = ++nextGitWorkflowRunIdRef.current;
      activeGitWorkflowRunRef.current = workflowRunId;
      isGitActionRunningRef.current = true;
      const isStillActiveRepo = () => activeRepoRef.current === repoAtStart;
      const releaseWorkflowRun = () => {
        if (activeGitWorkflowRunRef.current !== workflowRunId) return;
        activeGitWorkflowRunRef.current = null;
        isGitActionRunningRef.current = false;
        if (isStillActiveRepo()) {
          setIsGitActionRunning(false);
          setActiveGitCommand(null);
          setActiveGitActionLabel(null);
        }
      };

      const command = args[0] as GitCommandNameDto;
      if (command === 'pull') {
        setIsGitActionRunning(true);
        setActiveGitCommand(command);
        setActiveGitActionLabel(actionLabel || t('ui.useGitCommandWorkflow.runningPull'));
        try {
          await awaitPullTransfer(pullIntentFromArguments(repoAtStart, args, t), pullAbort.current.signal, t);
          return isStillActiveRepo();
        } catch {
          // The coordinator retains the exact failed source, branch and strategy for recovery.
          return false;
        } finally {
          releaseWorkflowRun();
        }
      }
      // This central recovery path deliberately routes every known Git failure.
      // eslint-disable-next-line complexity
      const recoverFromGitCommandFailure = async (failure: IpcErrorResult): Promise<boolean> => {
        const { error, gitError } = failure;
        const errorMessage = gitError?.output ?? (error || t('generated.components.layout.workflows.usegitcommandworkflow.error_while_running_git_69219c3a'));

        if (command === 'push' && isNoLocalCommitPushError(errorMessage)) {
          if (options?.skipAutoInitialCommitOnPushFailure) {
            workspace.setActiveTab('repo');
            setGitActionToast({
              msg: t('generated.components.layout.workflows.usegitcommandworkflow.push_not_possible_there_is_no_local_commit_yet_please_co_7a8286f0'),
              isError: true,
            });
            return false;
          }

          if (!options?.confirmedAutoInitialCommit) {
            const confirmationOpened = await requestInitialCommitConfirmationIfNeeded({
              commandLabel: `git ${args.join(' ')}`,
              repoPath: repoAtStart,
              confirmLabel: t('generated.components.layout.workflows.usegitcommandworkflow.commit_all_changes_and_push_72c5fb04'),
              onConfirm: async () => {
                await runGitCommand(args, successMsg, actionLabel, {
                  ...options,
                  confirmedAutoInitialCommit: true,
                });
              },
            });
            if (confirmationOpened) {
              return false;
            }
          }

          if (!isStillActiveRepo()) return false;
          const prepared = await ensureInitialCommitForPush({ expectedRepoPath: repoAtStart });
          if (!isStillActiveRepo()) return false;
          if (!prepared) {
            return false;
          }

          const argsWithUpstream = args;

          return runGitCommand(
            argsWithUpstream,
            t('generated.components.layout.workflows.usegitcommandworkflow.initial_commit_created_and_pushed_295fbe68'),
            t('generated.components.layout.workflows.usegitcommandworkflow.pushing_initial_commit_6b4afbb5'),
            {
              ...options,
              confirmedAutoInitialCommit: true,
              skipAutoInitialCommitOnPushFailure: true,
              skipAutoSetUpstreamOnPushFailure: true,
            },
            true,
          );
        }

        if (command === 'push') {
          const pushProtection = parseGitHubPushProtectionFailure(errorMessage);
          if (pushProtection) {
            const violation = pushProtection.violations[0];
            const unblockUrl = violation?.unblockUrl;
            const helpUrl = pushProtection.documentationUrl || pushProtection.securitySettingsUrl;
            const openUrl = async (url: string, fallbackMessage: string) => {
              try {
                if (!appClient.isAvailable()) throw new Error();
                const result = await appClient.openExternalUrl(url);
                if (!result.success) throw new Error();
              } catch {
                setGitActionToast({ msg: fallbackMessage, isError: true });
              }
            };
            setConfirmDialog({
              variant: 'danger',
              title: t('ui.useGitCommandWorkflow.gitHubBlockedThisPushBecauseOfA'),
              message: t('ui.useGitCommandWorkflow.gitHubPushProtectionFoundAPotentialSecret'),
              contextItems: [
                ...(violation?.secretType ? [{ label: t('ui.useGitCommandWorkflow.detectedSecret'), value: violation.secretType }] : []),
                ...(violation?.filePath
                  ? [{ label: t('ui.useGitCommandWorkflow.location'), value: `${violation.filePath}${violation.lineNumber ? `:${violation.lineNumber}` : ''}` }]
                  : []),
                ...(violation?.commitHash ? [{ label: t('ui.useGitCommandWorkflow.commit'), value: violation.commitHash }] : []),
                ...(pushProtection.violations.length > 1
                  ? [{ label: t('ui.useGitCommandWorkflow.additionalFindings'), value: String(pushProtection.violations.length - 1) }]
                  : []),
              ],
              irreversible: false,
              consequences: t('ui.useGitCommandWorkflow.thePushWasNotPerformedYourLocal'),
              confirmLabel: unblockUrl ? t('ui.useGitCommandWorkflow.openGitHubUnblockPage') : t('ui.useGitCommandWorkflow.close'),
              secondaryActionLabel: helpUrl ? t('ui.useGitCommandWorkflow.openGitHubHelp') : undefined,
              secondaryActionVariant: 'default',
              onConfirm: async () => {
                if (!unblockUrl) return;
                await openUrl(unblockUrl, t('ui.useGitCommandWorkflow.couldNotOpenTheGitHubUnblockPage'));
              },
              onSecondaryAction: helpUrl
                ? async () => {
                    await openUrl(helpUrl, t('ui.useGitCommandWorkflow.couldNotOpenGitHubHelp'));
                  }
                : undefined,
            });
            return false;
          }
        }

        const missingUpstream = isMissingUpstreamPushError(errorMessage);
        if (!isStillActiveRepo()) return false;
        if (missingUpstream) {
          requestRemoteTransfer({ repoPath: repoAtStart, mode: 'push' });
          setGitActionToast({
            msg: t('ui.useGitCommandWorkflow.pushUsesTheRemoteConfigurationSetAn'),
            isError: true,
          });
          return false;
        }
        if (await maybeRecoverRemoteSetup({ command, options, failureMessage: errorMessage, gitError })) {
          return false;
        }
        if (!isStillActiveRepo()) return false;
        if (maybeHandleSyncMismatchFailure({ command, failureMessage: errorMessage, args, successMsg, actionLabel, options })) {
          return false;
        }

        const diagnostic = gitError ?? errorMessage;
        const mergeInProgress = isMergeInProgressError(diagnostic);
        const cherryPickInProgress = isCherryPickInProgressError(diagnostic);
        if (!isStillActiveRepo()) return false;
        triggerRefresh();
        try {
          const statusAfter = await gitClient.runGitCommandForRepo(repoAtStart, 'statusPorcelain');
          if (!isStillActiveRepo()) return false;
          const porcelain = statusAfter.success && typeof statusAfter.data === 'string' ? statusAfter.data : null;
          const conflictPath = resolveConflictPathAfterGitFailure(porcelain, diagnostic);
          if (conflictPath) {
            workspace.setActiveTab('repo', () => {
              if (!isStillActiveRepo()) return;
              setConflictResolverPath(conflictPath);
              setGitActionToast({
                msg: mergeInProgress
                  ? t('ui.useGitCommandWorkflow.aMergeIsAlreadyInProgressAnd')
                  : cherryPickInProgress
                    ? t('ui.useGitCommandWorkflow.aCherryPickIsAlreadyInProgress')
                    : t('ui.useGitCommandWorkflow.mergeConflictOpeningTheConflictResolver'),
                isError: false,
              });
              triggerRefresh();
            });
            return false;
          }
        } catch {
          // ignore; fall through to generic error toast
        }

        if (mergeInProgress) {
          workspace.setActiveTab('repo');
          setGitActionToast({
            msg: t('generated.components.layout.workflows.usegitcommandworkflow.a_merge_is_already_active_merge_head_please_continue_or_65bed253'),
            isError: true,
          });
          return false;
        }

        if (cherryPickInProgress) {
          workspace.setActiveTab('repo');
          setGitActionToast({
            msg: t('ui.useGitCommandWorkflow.aCherryPickIsStillActiveCherry'),
            isError: true,
          });
          return false;
        }

        setGitActionToast(gitErrorToast(failure, t('generated.components.layout.workflows.usegitcommandworkflow.error_while_running_git_69219c3a')));
        return false;
      };

      try {
        if (await maybeHandlePushWithoutOrigin({ command, options })) {
          releaseWorkflowRun();
          return false;
        }
        if (!isStillActiveRepo()) {
          releaseWorkflowRun();
          return false;
        }

        const prepared = await prepareForcePushCommand(args, repoAtStart, isStillActiveRepo, recoverFromGitCommandFailure);
        if ('result' in prepared) {
          releaseWorkflowRun();
          return prepared.result;
        }
        args = prepared.args;

        const branchTarget = guidedBranchTarget(args);
        if (branchTarget) {
          try {
            return await executeGuidedBranchChange({
              repo: repoAtStart,
              target: branchTarget,
              signal: pullAbort.current.signal,
              current: isStillActiveRepo,
              refresh: triggerRefresh,
              conflict: (file) => {
                workspace.setActiveTab('repo', () => {
                  if (isStillActiveRepo()) setConflictResolverPath(file);
                });
              },
              toast: setGitActionToast,
              success: successMsg,
            });
          } finally {
            releaseWorkflowRun();
          }
        }
        if (await runGitCommandGuards({ args, command, repoPath: repoAtStart, successMsg, actionLabel, options })) {
          releaseWorkflowRun();
          return false;
        }
        if (!isStillActiveRepo()) {
          releaseWorkflowRun();
          return false;
        }
      } catch (error: any) {
        if (isStillActiveRepo()) {
          setGitActionToast({
            msg: error?.message ? localizeError(error, t) : t('generated.components.layout.workflows.usegitcommandworkflow.error_while_running_git_69219c3a'),
            isError: true,
          });
        }
        releaseWorkflowRun();
        return false;
      }
      setIsGitActionRunning(true);
      setActiveGitCommand(command);
      setActiveGitActionLabel(actionLabel || t('ui.useGitCommandWorkflow.runningGitCommand', { command }));

      try {
        if (needsCommitIdentity(args) && (!(await gitClient.ensureCommitIdentity(repoAtStart)) || !isStillActiveRepo())) return false;
        const r = await gitClient.runGitCommandForRepo(repoAtStart, command, ...args.slice(1));
        if (!isStillActiveRepo()) return false;
        if (r.success) {
          setGitActionToast({ msg: successMsg, isError: false });
          triggerRefresh();
          return true;
        }
        return recoverFromGitCommandFailure(r);
      } catch (e: any) {
        if (!isStillActiveRepo()) return false;
        return recoverFromGitCommandFailure({ success: false, error: e?.message ? localizeError(e, t) : '' });
      } finally {
        // Always clear the run lock (refs + UI state). Previously only React state was
        // reset here, which left isGitActionRunningRef/activeGitWorkflowRunRef stuck and
        // silently blocked every subsequent non-continuation runGitCommand call.
        releaseWorkflowRun();
      }
    },
    [
      ensureInitialCommitForPush,
      maybeHandlePushWithoutOrigin,
      maybeHandleSyncMismatchFailure,
      maybeRecoverRemoteSetup,
      requestInitialCommitConfirmationIfNeeded,
      runGitCommandGuards,
      setConfirmDialog,
      setConflictResolverPath,
      setGitActionToast,
      t,
      triggerRefresh,
      workspace,
    ],
  );

  runGitCommandRef.current = runGitCommand;

  return {
    activeGitActionLabel,
    activeGitCommand,
    isGitActionRunning,
    isGitActionRunningRef,
    runGitCommand,
    setActiveGitActionLabel,
  };
};
