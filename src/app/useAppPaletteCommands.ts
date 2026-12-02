import { useMemo } from 'react';
import type { PaletteCommand } from '@/components/CommandPalette';
import type { useAppState } from '@/components/layout/useAppState';
import { buildCherryPickAbortDialog, buildMergeAbortDialog, buildRebaseAbortDialog } from '@/components/staging-area/conflictAbortDialogs';
import type { CatalogTranslateFn } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import { requestRemoteTransfer } from '@/components/hosting/remoteTransferDialogState';
import { useHostingState } from '@/components/hosting/hostingState';
import type { AppRepositoryActions } from './createAppRepositoryActions';

type AppState = ReturnType<typeof useAppState>;
type Params = {
  state: AppState;
  t: CatalogTranslateFn;
  repositoryActions: AppRepositoryActions;
};

export const useAppPaletteCommands = ({ state, t, repositoryActions }: Params): PaletteCommand[] =>
  useMemo(
    () => [
      {
        id: 'repository-analytics',
        label: t('ui.useAppPaletteCommands.statisticsAnalytics'),
        keywords: t('ui.paletteKeywords.repository-analytics').split('|'),
        action: () => {
          state.onOpenRepositoryAnalytics();
        },
      },
      {
        id: 'repository-publish',
        label: t('ui.useAppPaletteCommands.publishRepository'),
        keywords: t('ui.paletteKeywords.repository-publish').split('|'),
        action: () => {
          if (state.activeRepo) state.onOpenRepositoryPublication();
        },
      },
      {
        id: 'tab-repos',
        label: t('generated.app.local_repos_c90bebd3'),
        keywords: t('ui.paletteKeywords.tab-repos').split('|'),
        action: () => state.setActiveTab('localRepos'),
      },
      {
        id: 'tab-repo',
        label: t('generated.app.repository_view_400eb999'),
        keywords: t('ui.paletteKeywords.tab-repo').split('|'),
        action: () => state.setActiveTab('repo'),
      },
      {
        id: 'tab-planner',
        label: t('generated.components.layout.main.maintopbar.project_planning_71556778'),
        keywords: t('ui.paletteKeywords.tab-planner').split('|'),
        action: () => state.setActiveTab('planner'),
      },
      {
        id: 'tab-hosting',
        label: t('ui.useAppPaletteCommands.hosting'),
        keywords: t('ui.paletteKeywords.tab-hosting').split('|'),
        action: () => state.setActiveTab('hosting'),
      },
      {
        id: 'tab-settings',
        label: t('generated.components.layout.main.mainprimarypane.settings_c6256784'),
        keywords: t('ui.paletteKeywords.tab-settings').split('|'),
        action: () => state.setActiveTab('settings'),
      },
      {
        id: 'remote-configuration',
        label: t('ui.useAppPaletteCommands.remoteConfiguration'),
        keywords: t('ui.paletteKeywords.remote-configuration').split('|'),
        action: () => {
          if (!state.activeRepo) return;
          state.setActiveTab('repo');
          state.onOpenRemoteConfig();
        },
      },
      {
        id: 'secret-scan-allowlist',
        label: t('ui.useAppPaletteCommands.secretScanAllowlist'),
        keywords: t('ui.paletteKeywords.secret-scan-allowlist').split('|'),
        action: () => {
          if (state.activeRepo) state.onOpenSecretScanAllowlist();
        },
      },
      {
        id: 'release-create',
        label: t('ui.useAppPaletteCommands.createRelease'),
        keywords: t('ui.paletteKeywords.release-create').split('|'),
        action: () => {
          if (state.activeRepo) state.onOpenReleaseCreator();
        },
      },
      {
        id: 'repository-refresh',
        label: t('ui.useAppPaletteCommands.refreshRepository'),
        keywords: t('ui.paletteKeywords.repository-refresh').split('|'),
        action: repositoryActions.refresh,
      },
      {
        id: 'fetch',
        label: t('generated.app.fetch_refresh_remote_88270faa'),
        keywords: t('ui.paletteKeywords.fetch').split('|'),
        action: repositoryActions.fetch,
      },
      {
        id: 'pull',
        label: t('generated.app.pull_8c55fb85'),
        keywords: t('ui.paletteKeywords.pull').split('|'),
        action: repositoryActions.pull,
      },
      {
        id: 'pull-rebase',
        label: t('generated.app.pull_rebase_5d462c6a'),
        keywords: t('ui.paletteKeywords.pull-rebase').split('|'),
        action: () => {
          if (state.activeRepo) requestRemoteTransfer({ repoPath: state.activeRepo, mode: 'pull', pullMode: 'rebase' });
        },
      },
      {
        id: 'push',
        label: t('generated.app.push_61ad6264'),
        keywords: t('ui.paletteKeywords.push').split('|'),
        action: repositoryActions.push,
      },
      {
        id: 'push-force',
        label: t('generated.app.push_force_with_lease_f7c67bfe'),
        keywords: t('ui.paletteKeywords.push-force').split('|'),
        action: () => {
          if (state.activeRepo) requestRemoteTransfer({ repoPath: state.activeRepo, mode: 'push', force: true });
        },
      },
      {
        id: 'branch-create',
        label: t('generated.app.create_branch_d8083e45'),
        keywords: t('ui.paletteKeywords.branch-create').split('|'),
        action: repositoryActions.createBranch,
      },
      {
        id: 'stash-push',
        label: t('generated.components.staging_area.usefileoperations.create_stash_ebe60340'),
        keywords: t('ui.paletteKeywords.stash-push').split('|'),
        action: () =>
          state.runGitCommand(
            gitClient.buildStashPushArgs(t('ui.useAppPaletteCommands.quickStashMessage'), { includeUntracked: false }),
            t('generated.app.stash_created_56116f06'),
          ),
      },
      {
        id: 'stash-pop',
        label: t('generated.app.apply_last_stash_pop_120593db'),
        keywords: t('ui.paletteKeywords.stash-pop').split('|'),
        action: () => state.runGitCommand(gitClient.buildStashPopArgs(), t('generated.app.stash_applied_4b30902e')),
      },
      {
        id: 'merge-abort',
        label: t('generated.components.layout.main.mainprimarypane.abort_merge_8f3c2f66'),
        keywords: t('ui.paletteKeywords.merge-abort').split('|'),
        action: () =>
          state.setConfirmDialog(
            buildMergeAbortDialog({
              t,
              onConfirm: () => state.runGitCommand(gitClient.buildMergeAbortArgs(), t('generated.app.merge_aborted_b602bf32')),
            }),
          ),
      },
      {
        id: 'merge-continue',
        label: t('generated.app.continue_merge_56cfed8e'),
        keywords: t('ui.paletteKeywords.merge-continue').split('|'),
        action: () => state.runGitCommand(gitClient.buildMergeContinueArgs(), t('generated.app.merge_continued_63b9ee36')),
      },
      {
        id: 'rebase-abort',
        label: t('generated.components.layout.main.mainprimarypane.abort_rebase_c924fd71'),
        keywords: t('ui.paletteKeywords.rebase-abort').split('|'),
        action: () =>
          state.setConfirmDialog(
            buildRebaseAbortDialog({
              t,
              onConfirm: () => state.runGitCommand(gitClient.buildRebaseAbortArgs(), t('generated.app.rebase_aborted_74ce61c8')),
            }),
          ),
      },
      {
        id: 'rebase-continue',
        label: t('generated.components.layout.main.mainprimarypane.continue_rebase_828a1cd9'),
        keywords: t('ui.paletteKeywords.rebase-continue').split('|'),
        action: () => state.runGitCommand(gitClient.buildRebaseContinueArgs(), t('generated.app.rebase_continued_181b298d')),
      },
      {
        id: 'cherry-pick-abort',
        label: t('generated.components.layout.main.mainprimarypane.abort_cherry_pick_5b6c7d8e'),
        keywords: t('ui.paletteKeywords.cherry-pick-abort').split('|'),
        action: () =>
          state.setConfirmDialog(
            buildCherryPickAbortDialog({
              t,
              onConfirm: () => state.runGitCommand(gitClient.buildCherryPickAbortArgs(), t('generated.app.cherry_pick_aborted_c9d0e1f2')),
            }),
          ),
      },
      {
        id: 'cherry-pick-continue',
        label: t('generated.components.layout.main.mainprimarypane.continue_cherry_pick_1d2e3f4a'),
        keywords: t('ui.paletteKeywords.cherry-pick-continue').split('|'),
        action: () => state.runGitCommand(gitClient.buildCherryPickContinueArgs(), t('generated.app.cherry_pick_continued_a1b2c3d4')),
      },
      {
        id: 'open-folder',
        label: t('generated.app.open_repository_09ccbb87'),
        keywords: t('ui.paletteKeywords.open-folder').split('|'),
        action: repositoryActions.open,
      },
      {
        id: 'clone-url',
        label: t('generated.app.clone_repository_from_url_94b504ff'),
        keywords: t('ui.paletteKeywords.clone-url').split('|'),
        action: repositoryActions.clone,
      },
      {
        id: 'fork-url',
        label: t('ui.useAppPaletteCommands.forkHosting'),
        keywords: t('ui.paletteKeywords.fork-url').split('|'),
        action: () => {
          useHostingState.getState().navigate('repositories');
          state.setActiveTab('hosting');
        },
      },
      {
        id: 'add-remote',
        label: t('generated.app.add_remote_3a4267c1'),
        keywords: t('ui.paletteKeywords.add-remote').split('|'),
        action: () => {
          if (!state.activeRepo) return;
          state.setActiveTab('repo');
          state.onOpenRemoteConfig();
        },
      },
    ],
    [state, t, repositoryActions],
  );
