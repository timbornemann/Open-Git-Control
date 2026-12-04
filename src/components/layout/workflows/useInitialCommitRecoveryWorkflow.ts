import { freshRead } from '@/data/clientCache';
import { useCallback, type Dispatch, type SetStateAction } from 'react';
import { useLanguageTranslations, type AppLanguage } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import { gitErrorToast } from '@/utils/gitErrorToast';
import { GitIpcError } from '@/services/gitIpcError';
import type { ToastMessage } from '@/types/git';
import { isWorkTreeRequiredError } from '@/utils/gitPushRecovery';
import type { NavigateToTab } from '@/app/state/contracts';
import type { ConfirmDialogState } from '@/components/layout/layoutTypes';

async function isInitialBranch(repoPath: string): Promise<boolean> {
  const head = await gitClient.getRepositoryHead(repoPath);
  if (!head.success) throw new GitIpcError(head);
  return head.data.kind === 'unborn';
}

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
  const ensureInitialCommitForPush = useCallback(
    async (options: { skipBareRepoRecovery?: boolean; expectedRepoPath?: string } = {}): Promise<boolean> => {
      if (!gitClient.isAvailable()) return false;
      const repoPath = options.expectedRepoPath || getActiveRepo();
      if (!repoPath || getActiveRepo() !== repoPath) return false;
      try {
        if (!(await isInitialBranch(repoPath))) return getActiveRepo() === repoPath;
        if (!(await gitClient.ensureCommitIdentity(repoPath)) || getActiveRepo() !== repoPath) return false;
      } catch (error: unknown) {
        setGitActionToast({
          msg: error instanceof Error ? error.message : t('ui.useInitialCommitRecoveryWorkflow.couldNotCheckGitIdentity'),
          isError: true,
          gitError: error instanceof GitIpcError ? error.gitError : undefined,
        });
        return false;
      }

      const isIdentityMissingError = (message: string) =>
        /please tell me who you are/i.test(message) ||
        /unable to auto-detect email address/i.test(message) ||
        /user\.name/i.test(message) ||
        /user\.email/i.test(message);
      const isNothingToCommitError = (message: string) => /nothing to commit/i.test(message) || /working tree clean/i.test(message);

      const statusResult = await freshRead(() => gitClient.runGitCommandForRepo(repoPath, 'statusPorcelain'));
      const hasChanges = Boolean(statusResult.success && String(statusResult.data || '').trim().length > 0);

      if (hasChanges) {
        const addResult = await gitClient.runGitCommandForRepo(repoPath, 'add', '-A');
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

      const commitResult = hasChanges
        ? await gitClient.runGitCommandForRepo(repoPath, 'commit', '-m', commitMessage)
        : await gitClient.runGitCommandForRepo(repoPath, 'commit', '--allow-empty', '-m', commitMessage);
      if (commitResult.success) {
        return true;
      }

      const commitError = commitResult.gitError?.output ?? commitResult.error;
      if (isNothingToCommitError(commitError)) {
        const emptyCommitResult = await gitClient.runGitCommandForRepo(repoPath, 'commit', '--allow-empty', '-m', commitMessage);
        if (emptyCommitResult.success) {
          return true;
        }
        const emptyCommitError = emptyCommitResult.gitError?.output ?? emptyCommitResult.error;
        if (!options.skipBareRepoRecovery && isWorkTreeRequiredError(emptyCommitError)) {
          const recovered = await recoverBareRepoForPush();
          if (!recovered) {
            return false;
          }
          return ensureInitialCommitForPush({ skipBareRepoRecovery: true, expectedRepoPath: getActiveRepo() || undefined });
        }
        if (isIdentityMissingError(emptyCommitError)) {
          setActiveTab('repo');
          setGitActionToast({
            msg: t('generated.components.layout.workflows.useinitialcommitrecoveryworkflow.could_not_auto_prepare_push_missing_git_user_name_user_e_bb15207e'),
            isError: true,
          });
          return false;
        }
        setGitActionToast(
          gitErrorToast(
            emptyCommitResult,
            t('generated.components.layout.workflows.useinitialcommitrecoveryworkflow.automatic_initial_commit_failed_04edc3ad'),
          ),
        );
        return false;
      }

      if (!options.skipBareRepoRecovery && isWorkTreeRequiredError(commitError)) {
        const recovered = await recoverBareRepoForPush();
        if (!recovered) {
          return false;
        }
        return ensureInitialCommitForPush({ skipBareRepoRecovery: true, expectedRepoPath: getActiveRepo() || undefined });
      }

      if (isIdentityMissingError(commitError)) {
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
    [commitMessage, getActiveRepo, recoverBareRepoForPush, setActiveTab, setGitActionToast, t],
  );

  const requestInitialCommitConfirmationIfNeeded = useCallback(
    async (params: { commandLabel: string; confirmLabel: string; onConfirm: () => Promise<void>; repoPath?: string }): Promise<boolean> => {
      if (!gitClient.isAvailable()) return false;
      const repoPath = params.repoPath || getActiveRepo();
      if (!repoPath || getActiveRepo() !== repoPath) return false;

      let changedFiles: number | null = null;
      const initial = await isInitialBranch(repoPath).catch(() => false);
      if (!initial || getActiveRepo() !== repoPath) return false;
      try {
        const statusResult = await freshRead(() => gitClient.runGitCommandForRepo(repoPath, 'statusPorcelain'));
        if (statusResult.success) {
          changedFiles = String(statusResult.data || '')
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean).length;
        }
      } catch {
        changedFiles = null;
      }

      if (changedFiles === 0 || getActiveRepo() !== repoPath) {
        return false;
      }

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
              value:
                changedFiles === null
                  ? t('generated.components.layout.workflows.useinitialcommitrecoveryworkflow.status_could_not_be_read_69bd4231')
                  : t('ui.useInitialCommitRecoveryWorkflow.affectedFiles', { count: changedFiles }),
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
      return true;
    },
    [commitMessage, getActiveRepo, setActiveTab, setConfirmDialog, t],
  );

  return {
    ensureInitialCommitForPush,
    requestInitialCommitConfirmationIfNeeded,
  };
};
