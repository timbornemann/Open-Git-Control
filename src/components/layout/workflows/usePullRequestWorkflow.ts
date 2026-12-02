import { formatTranslated } from '@/shared/formatTranslated';
import { useCallback, useRef, type Dispatch, type SetStateAction } from 'react';
import { useLanguageTranslations, type AppLanguage } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import { githubClient } from '@/legacy/github/githubClient';
import { parsePrOwnerRepoFromRemote } from '@/hooks/usePullRequests';
import type { RepoOwnerRef } from '@/types/git';
import type { RunGitCommandOptions } from '@/components/layout/state/appStateShared';
import type { ConfirmDialogState } from '@/components/layout/layoutTypes';
import { ipcActionError } from '@/utils/ipcActionError';

type Toast = { msg: string; isError: boolean };

type CreatePullRequest = (input: { title: string; body: string; head: string; base: string; currentBranch: string }) => Promise<boolean>;

type RunGitCommand = (args: string[], successMsg: string, actionLabel?: string, options?: RunGitCommandOptions) => Promise<boolean>;

type Params = {
  activeRepo: string | null;
  githubHost: string;
  ownerRepo: RepoOwnerRef | null;
  createPullRequest: CreatePullRequest;
  currentBranch: string;
  newPRTitle: string;
  newPRBody: string;
  newPRHead: string;
  newPRBase: string;
  runGitCommand: RunGitCommand;
  refreshRemoteState: (showToast?: boolean) => unknown;
  confirmDangerousOps: boolean;
  setConfirmDialog: Dispatch<SetStateAction<ConfirmDialogState | null>>;
  setGitActionToast: (toast: Toast) => void;
  triggerRefresh: () => void;
  language: AppLanguage;
};

export const usePullRequestWorkflow = ({
  activeRepo,
  githubHost,
  ownerRepo,
  createPullRequest,
  currentBranch,
  newPRTitle,
  newPRBody,
  newPRHead,
  newPRBase,
  runGitCommand,
  refreshRemoteState,
  confirmDangerousOps,
  setConfirmDialog,
  setGitActionToast,
  triggerRefresh,
  language,
}: Params) => {
  const { t, tr } = useLanguageTranslations(language);
  const mergeInFlightRef = useRef(new Set<string>());
  const ownerRepoScope = ownerRepo ? `${ownerRepo.owner}/${ownerRepo.repo}` : '';
  const ownerRepoScopeRef = useRef(ownerRepoScope);
  ownerRepoScopeRef.current = ownerRepoScope;
  const activeRepoRef = useRef(activeRepo);
  activeRepoRef.current = activeRepo;

  const handleCreatePR = useCallback(async () => {
    await createPullRequest({
      title: newPRTitle,
      body: newPRBody,
      head: newPRHead,
      base: newPRBase,
      currentBranch,
    });
  }, [createPullRequest, currentBranch, newPRBase, newPRBody, newPRHead, newPRTitle]);

  const handleOpenPR = useCallback(
    async (url: string) => {
      if (!githubClient.isAvailable()) return;
      const error = await ipcActionError(() => githubClient.openExternalUrl(url), tr('Der Link konnte nicht geöffnet werden.', 'Could not open the link.'));
      if (error) setGitActionToast({ msg: error, isError: true });
    },
    [setGitActionToast, tr],
  );

  const handleCopyPRUrl = useCallback(
    async (url: string) => {
      try {
        await navigator.clipboard.writeText(url);
        setGitActionToast({ msg: t('generated.components.layout.workflows.usepullrequestworkflow.copied_pr_url_5326d67e'), isError: false });
      } catch {
        setGitActionToast({ msg: t('generated.components.layout.workflows.usepullrequestworkflow.could_not_copy_pr_url_15ef5c92'), isError: true });
      }
    },
    [setGitActionToast, t],
  );

  const handleMergePR = useCallback(
    async (prNumber: number, mergeMethod: 'merge' | 'squash' | 'rebase' = 'merge') => {
      if (!githubClient.isAvailable() || !ownerRepo) return;
      const mergeKey = `${ownerRepo.owner}/${ownerRepo.repo}#${prNumber}`;
      const scopeAtStart = ownerRepoScope;
      const repoAtStart = activeRepo;

      const executeMerge = async () => {
        if (mergeInFlightRef.current.has(mergeKey)) return;
        mergeInFlightRef.current.add(mergeKey);
        try {
          if (!repoAtStart || !gitClient.isAvailable()) return;
          const authorization = await gitClient.getRepoOriginUrl(repoAtStart);
          if (activeRepoRef.current !== repoAtStart || ownerRepoScopeRef.current !== scopeAtStart) return;
          if (!authorization.success) {
            setGitActionToast({
              msg: authorization.error || tr('Das zugehoerige Repository ist nicht mehr aktiv.', 'The associated repository is no longer active.'),
              isError: true,
            });
            return;
          }
          const result = await githubClient.mergePullRequest({
            owner: ownerRepo.owner,
            repo: ownerRepo.repo,
            pullNumber: prNumber,
            mergeMethod,
          });
          if (ownerRepoScopeRef.current !== scopeAtStart) return;

          if (!result.success || result.data.merged !== true) {
            setGitActionToast({
              msg:
                (!result.success ? result.error : result.data.message) ||
                t('generated.components.layout.workflows.usepullrequestworkflow.could_not_merge_pr_964a5a04'),
              isError: true,
            });
            return;
          }

          setGitActionToast({ msg: formatTranslated(tr, 'PR #{0} wurde gemergt.', 'PR #{0} merged.', prNumber), isError: false });
          refreshRemoteState(true);
          triggerRefresh();
        } catch (error: any) {
          if (ownerRepoScopeRef.current !== scopeAtStart) return;
          setGitActionToast({
            msg: error?.message || t('generated.components.layout.workflows.usepullrequestworkflow.could_not_merge_pr_964a5a04'),
            isError: true,
          });
        } finally {
          mergeInFlightRef.current.delete(mergeKey);
        }
      };

      if (confirmDangerousOps) {
        setConfirmDialog({
          variant: 'danger',
          title: formatTranslated(tr, 'Pull Request #{0} mergen?', 'Merge pull request #{0}?', prNumber),
          message: formatTranslated(
            tr,
            'Dieser Vorgang merged PR #{0} per {1} in {2}/{3}.',
            'This will merge PR #{0} with {1} into {2}/{3}.',
            prNumber,
            mergeMethod,
            ownerRepo.owner,
            ownerRepo.repo,
          ),
          contextItems: [
            { label: t('generated.components.layout.cloneprogressmodal.repository_3c2e75cb'), value: `${ownerRepo.owner}/${ownerRepo.repo}` },
            { label: t('generated.components.layout.workflows.usepullrequestworkflow.method_bde313dd'), value: mergeMethod },
          ],
          irreversible: true,
          consequences: t('generated.components.layout.workflows.usepullrequestworkflow.the_remote_pr_will_be_completed_on_github_and_the_target_b6cc8731'),
          confirmLabel: t('generated.components.layout.sidebar.githubconnectedcontent.merge_pr_4b999c62'),
          onConfirm: executeMerge,
        });
        return;
      }

      await executeMerge();
    },
    [activeRepo, confirmDangerousOps, ownerRepo, ownerRepoScope, refreshRemoteState, setConfirmDialog, setGitActionToast, t, tr, triggerRefresh],
  );

  const handleCheckoutPR = useCallback(
    async (prNumber: number, headRef: string) => {
      const repoAtStart = activeRepo;
      const scopeAtStart = ownerRepoScope;
      if (!repoAtStart || !gitClient.isAvailable()) return;
      const targetBranch = gitClient.getPullRequestBranchName(prNumber, headRef);
      let fetchRemote = 'origin';
      if (ownerRepo?.headOwner) {
        const remotesResult = await gitClient.runGitCommandForRepo(repoAtStart, 'remote', '-v');
        if (activeRepoRef.current !== repoAtStart || ownerRepoScopeRef.current !== scopeAtStart) return;
        if (!remotesResult.success) {
          setGitActionToast({
            msg: remotesResult.error || tr('Remotes konnten nicht geladen werden.', 'Could not load remotes.'),
            isError: true,
          });
          return;
        }
        const matchingRemote = String(remotesResult.data || '')
          .split(/\r?\n/)
          .map((line) => line.match(/^(\S+)\s+(\S+)\s+\(fetch\)$/))
          .find((match) => {
            if (!match) return false;
            const parsed = parsePrOwnerRepoFromRemote(match[2], githubHost);
            return parsed?.owner === ownerRepo.owner && parsed.repo === ownerRepo.repo;
          });
        const normalizedHost =
          githubHost
            .trim()
            .replace(/^https?:\/\//i, '')
            .replace(/\/+$/, '') || 'github.com';
        fetchRemote = matchingRemote?.[1] || `https://${normalizedHost}/${encodeURIComponent(ownerRepo.owner)}/${encodeURIComponent(ownerRepo.repo)}.git`;
      }
      const fetched = await runGitCommand(
        gitClient.buildFetchPullRequestBranchArgs(prNumber, fetchRemote),
        formatTranslated(tr, 'PR #{0} Branch geladen.', 'Loaded branch for PR #{0}.', prNumber),
        formatTranslated(tr, 'PR #{0} wird geladen...', 'Loading PR #{0}...', prNumber),
        { skipDirtyGuard: true },
      );
      if (!fetched || activeRepoRef.current !== repoAtStart || ownerRepoScopeRef.current !== scopeAtStart) return;
      const localBranchResult = await gitClient.runGitCommandForRepo(repoAtStart, 'branch', '--list', targetBranch);
      if (activeRepoRef.current !== repoAtStart || ownerRepoScopeRef.current !== scopeAtStart) return;
      if (!localBranchResult.success) {
        setGitActionToast({
          msg: localBranchResult.error || tr('Lokaler PR-Branch konnte nicht geprueft werden.', 'Could not inspect the local PR branch.'),
          isError: true,
        });
        return;
      }
      const localBranchExists = String(localBranchResult.data || '')
        .split(/\r?\n/)
        .some((line) => line.trim().replace(/^\*\s+/, '') === targetBranch);
      const checkedOut = await runGitCommand(
        localBranchExists ? gitClient.buildCheckoutExistingPullRequestBranchArgs(targetBranch) : gitClient.buildCheckoutPullRequestBranchArgs(targetBranch),
        formatTranslated(tr, 'PR-Branch {0} ausgecheckt.', 'Checked out PR branch {0}.', targetBranch),
      );
      if (!checkedOut || activeRepoRef.current !== repoAtStart || ownerRepoScopeRef.current !== scopeAtStart) return;

      const [setRemoteArgs, setMergeArgs] = gitClient.buildPullRequestUpstreamConfigArgs(targetBranch, fetchRemote, prNumber);
      const remoteResult = await gitClient.runGitCommandForRepo(repoAtStart, setRemoteArgs[0], ...setRemoteArgs.slice(1));
      if (activeRepoRef.current !== repoAtStart || ownerRepoScopeRef.current !== scopeAtStart) return;
      if (!remoteResult.success) {
        setGitActionToast({
          msg: remoteResult.error || tr('PR-Upstream konnte nicht eingerichtet werden.', 'Could not configure the PR upstream.'),
          isError: true,
        });
        return;
      }
      const mergeResult = await gitClient.runGitCommandForRepo(repoAtStart, setMergeArgs[0], ...setMergeArgs.slice(1));
      if (activeRepoRef.current !== repoAtStart || ownerRepoScopeRef.current !== scopeAtStart) return;
      if (!mergeResult.success) {
        setGitActionToast({
          msg: mergeResult.error || tr('PR-Upstream konnte nicht eingerichtet werden.', 'Could not configure the PR upstream.'),
          isError: true,
        });
      }
    },
    [activeRepo, githubHost, ownerRepo, ownerRepoScope, runGitCommand, setGitActionToast, tr],
  );

  return {
    handleCheckoutPR,
    handleCopyPRUrl,
    handleCreatePR,
    handleMergePR,
    handleOpenPR,
  };
};
