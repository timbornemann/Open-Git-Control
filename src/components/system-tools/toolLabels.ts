import type { CatalogTranslateFn } from '@/i18n';
import type { SystemToolId, SystemToolState } from '@/shared/ipc/systemTools';
export const toolName = (id: SystemToolId) => (id === 'git' ? 'Git' : id === 'git-lfs' ? 'Git LFS' : 'GitHub CLI');
export const toolPurpose = (id: SystemToolId, t: CatalogTranslateFn) =>
  id === 'git'
    ? t('ui.toolLabels.requiredForLocalGitOperations')
    : id === 'git-lfs'
      ? t('ui.toolLabels.optionalForLargeFilesAndLfsTransfers')
      : t('ui.toolLabels.optionalForSigningInThroughGitHubCli');
export const toolStateLabel = (state: SystemToolState, t: CatalogTranslateFn) =>
  state === 'checking'
    ? t('ui.toolLabels.checking')
    : state === 'available'
      ? t('ui.toolLabels.available')
      : state === 'missing'
        ? t('ui.toolLabels.notFound')
        : t('ui.toolLabels.notExecutable');
export const toolPhaseLabel = (phase: string, t: CatalogTranslateFn) =>
  phase === 'preparing'
    ? t('ui.toolLabels.preparingInstallation')
    : phase === 'installing'
      ? t('ui.toolLabels.installingPackage')
      : t('ui.toolLabels.verifyingTool');
