import { freshRead } from '@/data/clientCache';
import { useCallback, type Dispatch, type SetStateAction } from 'react';
import { useLanguageTranslations, type AppLanguage } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import { gitErrorToast } from '@/utils/gitErrorToast';
import { GitIpcError } from '@/services/gitIpcError';
import type { ToastMessage } from '@/types/git';
import type { IpcErrorResult } from '@/types/ipc';
import { isWorkTreeRequiredError } from '@/utils/gitPushRecovery';
import type { NavigateToTab } from '@/app/state/contracts';
import type { ConfirmDialogState } from '@/components/layout/layoutTypes';

async function isInitialBranch(repoPath: string): Promise<boolean> {
  const head = await gitClient.getRepositoryHead(repoPath);
  if (!head.success) throw new GitIpcError(head);
  return head.data.kind === 'unborn';
}

function gitOutput(failure: IpcErrorResult): string {
  return failure.gitError?.output ?? failure.error;
}

type InitialCommitRequest = {
  repoPath: string;
  commandLabel: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
  confirmed?: boolean;
  skipBareRepoRecovery?: boolean;
};

type Params = {
  getActiveRepo: () => string | null;
  recoverBareRepoForPush: () => Promise<boolean>;
  setActiveTab: NavigateToTab;
  setConfirmDialog: Dispatch<SetStateAction<ConfirmDialogState | null>>;
  setGitActionToast: (toast: ToastMessage) => void;
  language: AppLanguage;
};

export const useInitialCommitRecoveryWorkflow = ({
  getActiveRepo,
  recoverBareRepoForPush,
  setActiveTab,
  setConfirmDialog,
  setGitActionToast,
  language,
}: Params) => {
  const { t } = useLanguageTranslations(language);
  const commitMessage = t('generated.components.layout.workflows.useinitialcommitrecoveryworkflow.initial_commit_de27cf34');
  const requestConfirmation = useCallback(
    (params: InitialCommitRequest, changedFiles: number) => {
      const { repoPath } = params;
      setActiveTab('repo', () => {
        if (getActiveRepo() !== repoPath) return;
        setConfirmDialog({
          variant: 'danger',
          title: t('generated.components.layout.workflows.useinitialcommitrecoveryworkflow.initial_commit_with_all_local_changes_0bd00588'),
          message: t(
            'generated.components.layout.workflows.useinitialcommitrecoveryworkflow.this_repository_has_no_local_commit_yet_to_push_it_now_a_aa3b8ab1',
          ),
          contextItems: [
            { label: t('generated.components.commit_graph.commitgraph.command_26cfbea8'), value: params.commandLabel },
            {
              label: t('generated.components.layout.workflows.usegitcommandguardworkflow.local_changes_fc4435ff'),
              value: t('ui.useInitialCommitRecoveryWorkflow.affectedFiles', { count: changedFiles }),
            },
            {
              label: t('generated.components.layout.workflows.useinitialcommitrecoveryworkflow.automatic_step_54ebc5e4'),
              value: `git add -A && git commit -m ${JSON.stringify(commitMessage)}`,
            },
          ],
          irreversible: false,
          consequences: t(
            'generated.components.layout.workflows.useinitialcommitrecoveryworkflow.please_check_first_that_the_working_tree_does_not_contai_a7038b17',
          ),
          confirmLabel: params.confirmLabel,
          onConfirm: async () => {
            if (getActiveRepo() !== repoPath) return;
            await params.onConfirm();
          },
        });
      });
    },
    [commitMessage, getActiveRepo, setActiveTab, setConfirmDialog, t],
  );

  const ensureInitialCommitForPush = useCallback(
    async (options: InitialCommitRequest): Promise<boolean> => {
      const { repoPath } = options;
      if (!gitClient.isAvailable() || getActiveRepo() !== repoPath) return false;
      const retryWithWorktree = async () => {
        if (!(await recoverBareRepoForPush())) return false;
        const worktree = getActiveRepo();
        if (!worktree) return false;
        return ensureInitialCommitForPush({ ...options, repoPath: worktree, skipBareRepoRecovery: true, confirmed: false });
      };

      let statusResult;
      try {
        if (!(await isInitialBranch(repoPath))) return getActiveRepo() === repoPath;
        if (getActiveRepo() !== repoPath || !(await gitClient.ensureCommitIdentity(repoPath)) || getActiveRepo() !== repoPath) return false;
        statusResult = await freshRead(() => gitClient.runGitCommandForRepo(repoPath, 'statusPorcelain'));
      } catch (error: unknown) {
        if (getActiveRepo() !== repoPath) return false;
        setGitActionToast({
          msg:
            error instanceof Error
              ? error.message
              : t('generated.components.layout.workflows.useinitialcommitrecoveryworkflow.automatic_initial_commit_failed_04edc3ad'),
          isError: true,
          gitError: error instanceof GitIpcError ? error.gitError : undefined,
        });
        return false;
      }

      if (getActiveRepo() !== repoPath) return false;
      if (!statusResult.success) {
        if (!options.skipBareRepoRecovery && isWorkTreeRequiredError(gitOutput(statusResult))) return retryWithWorktree();
        setGitActionToast(
          gitErrorToast(statusResult, t('generated.components.layout.workflows.useinitialcommitrecoveryworkflow.status_could_not_be_read_69bd4231')),
        );
        return false;
      }

      // Use the same fresh status for the confirmation and the decision to stage all files.
      const changedFiles = statusResult.data.split('\n').filter((line) => line.trim()).length;
      if (changedFiles && !options.confirmed) {
        requestConfirmation(options, changedFiles);
        return false;
      }
      if (changedFiles) {
        const addResult = await gitClient.runGitCommandForRepo(repoPath, 'add', '-A');
        if (getActiveRepo() !== repoPath) return false;
        if (!addResult.success) {
          setGitActionToast(
            gitErrorToast(
              addResult,
              t('generated.components.layout.workflows.useinitialcommitrecoveryworkflow.could_not_stage_changes_automatically_b576daaf'),
            ),
          );
          return false;
        }
      }

      let commitResult = changedFiles
        ? await gitClient.runGitCommandForRepo(repoPath, 'commit', '-m', commitMessage)
        : await gitClient.runGitCommandForRepo(repoPath, 'commit', '--allow-empty', '-m', commitMessage);
      if (getActiveRepo() !== repoPath) return false;
      if (commitResult.success) return true;
      if (changedFiles && /nothing to commit|working tree clean/i.test(gitOutput(commitResult))) {
        commitResult = await gitClient.runGitCommandForRepo(repoPath, 'commit', '--allow-empty', '-m', commitMessage);
        if (getActiveRepo() !== repoPath) return false;
        if (commitResult.success) return true;
      }

      const commitError = gitOutput(commitResult);
      if (!options.skipBareRepoRecovery && isWorkTreeRequiredError(commitError)) return retryWithWorktree();
      if (/please tell me who you are|unable to auto-detect email address|user\.(name|email)/i.test(commitError)) {
        setActiveTab('repo');
        setGitActionToast({
          msg: t('generated.components.layout.workflows.useinitialcommitrecoveryworkflow.could_not_auto_prepare_push_missing_git_user_name_user_e_bb15207e'),
          isError: true,
        });
        return false;
      }

      setGitActionToast(
        gitErrorToast(commitResult, t('generated.components.layout.workflows.useinitialcommitrecoveryworkflow.automatic_initial_commit_failed_04edc3ad')),
      );
      return false;
    },
    [commitMessage, getActiveRepo, recoverBareRepoForPush, requestConfirmation, setActiveTab, setGitActionToast, t],
  );

  return { ensureInitialCommitForPush };
};
