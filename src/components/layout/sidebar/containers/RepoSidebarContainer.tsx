import React, { useEffect, useState } from 'react';
import { FolderOpen, UploadCloud } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { useRepositoryContext, useUIContext } from '@/contexts/AppStateContext';
import { BranchPanel } from '@/components/sidebar/BranchPanel';
import { TagPanel } from '@/components/sidebar/TagPanel';
import { SubmodulePanel } from '@/components/sidebar/SubmodulePanel';
import { RepositoryLicensePanel } from '@/components/sidebar/RepositoryLicensePanel';
import { HostingSidebar } from '@/components/hosting/HostingSidebar';
import { useOpenRepositoryPath } from '@/hooks/useOpenRepositoryPath';
import { useI18n } from '@/i18n';
import { requestRemoteTransfer } from '@/components/hosting/remoteTransferDialogState';
import { BranchCleanupDialog } from '@/components/branch-cleanup/BranchCleanupDialog';
import { RepositoryQuickAccess } from '../RepositoryQuickAccess';

export const RepoSidebarContainer: React.FC = React.memo(() => {
  const ui = useUIContext();
  const repository = useRepositoryContext();
  const { t } = useI18n();
  const openRepositoryPath = useOpenRepositoryPath();
  const [cleanupRepo, setCleanupRepo] = useState<string | null>(null);
  useEffect(() => setCleanupRepo(null), [repository.activeRepo]);
  if (!repository.activeRepo) return null;
  const openCleanup = () => setCleanupRepo(repository.activeRepo);
  return (
    <div className="repo-cockpit">
      <div className="repo-cockpit-header">
        <span className="repo-cockpit-kicker">{t('ui.repoSidebarContainer.repositoryWorkspace')}</span>
        <strong className="repo-cockpit-title">{repository.activeRepo.split(/[\\/]/).pop()}</strong>
        <div className="repo-cockpit-path-row">
          <small className="repo-cockpit-path" title={repository.activeRepo}>
            {repository.activeRepo}
          </small>
          <IconButton
            className="repo-cockpit-path-open"
            size="xs"
            aria-label={t('ui.repoSidebarContainer.openProjectFolder')}
            icon={<FolderOpen size={14} />}
            onClick={() => void openRepositoryPath({ action: 'open', repoPath: repository.activeRepo! })}
          />
          <IconButton
            size="xs"
            aria-label={t('ui.repoSidebarContainer.publishRepository')}
            title={t('ui.repoSidebarContainer.publishRepository')}
            icon={<UploadCloud size={14} />}
            onClick={() => ui.onOpenRepositoryPublication?.()}
          />
        </div>
      </div>
      <RepositoryQuickAccess onOpenWorkspace={repository.onOpenRepoWorkspace} onCleanup={openCleanup} />
      <HostingSidebar local />
      <RepositoryLicensePanel repoPath={repository.activeRepo} />
      <BranchPanel
        branches={repository.branches}
        isCreatingBranch={repository.isCreatingBranch}
        onSetCreatingBranch={repository.onSetCreatingBranch}
        onCreateBranch={repository.onCreateBranch}
        onCheckoutBranch={repository.onCheckoutBranch}
        onSetBranchContextMenu={repository.onSetBranchContextMenu}
        collapsed={ui.isBranchPanelCollapsed}
        onToggleCollapsed={ui.onToggleBranchPanelCollapsed}
        onCleanup={openCleanup}
      />
      <TagPanel
        tags={repository.tags}
        tagConflicts={repository.tagConflicts}
        onCreateTag={repository.onCreateTag}
        onPushTags={() => requestRemoteTransfer({ repoPath: repository.activeRepo!, mode: 'push', tagNames: repository.tags, selectTags: true })}
        onDeleteTag={repository.onDeleteTag}
        onSelectTag={repository.onSelectTag}
        collapsed={ui.isTagPanelCollapsed}
        onToggleCollapsed={ui.onToggleTagPanelCollapsed}
      />
      <SubmodulePanel
        submodules={repository.submodules}
        onInitUpdate={repository.onSubmoduleInitUpdate}
        onSync={repository.onSubmoduleSync}
        onOpenSubmodule={repository.onOpenSubmodule}
        collapsed={ui.isSubmodulePanelCollapsed}
        onToggleCollapsed={ui.onToggleSubmodulePanelCollapsed}
      />
      {cleanupRepo === repository.activeRepo && (
        <BranchCleanupDialog
          key={repository.activeRepo}
          repoPath={repository.activeRepo}
          onClose={() => setCleanupRepo(null)}
          onOpenWorktree={(path) => {
            setCleanupRepo(null);
            void repository.onAddRepo(path).catch((error: unknown) => {
              repository.onToast(error instanceof Error ? error.message : t('ui.useWorkspaceDomain.couldNotOpenTheRepository'), true);
            });
          }}
          onChanged={() => {
            repository.triggerRefresh();
            repository.triggerCommitRefresh();
          }}
        />
      )}
    </div>
  );
});
RepoSidebarContainer.displayName = 'RepoSidebarContainer';
