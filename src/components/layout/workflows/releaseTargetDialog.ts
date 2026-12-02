import type { CatalogTranslateFn } from '@/i18n';
import type { ConfirmDialogState } from '@/components/layout/layoutTypes';
import type { GitHubReleaseTargetDto } from '@/types/githubDtos';

export function releaseTargetDialog(
  target: GitHubReleaseTargetDto,
  repository: string,
  t: CatalogTranslateFn,
  continueWith: (mode: 'remote' | 'push-local') => Promise<void>,
  cancel: () => void,
): ConfirmDialogState {
  return {
    variant: 'confirm',
    title: t('ui.releaseTargetDialog.unpushedCommitsBeforeRelease'),
    message: t('ui.releaseTargetDialog.missingCommits', { count: target.ahead }),
    contextItems: [
      { label: t('ui.releaseTargetDialog.repository'), value: repository },
      { label: t('ui.releaseTargetDialog.targetBranch'), value: target.targetBranch || target.target },
      { label: t('ui.releaseTargetDialog.localCommit'), value: target.localSha?.slice(0, 12) || t('utils.display.noValue') },
      {
        label: t('ui.releaseTargetDialog.commitOnGitHub'),
        value: target.remoteSha?.slice(0, 12) || t('ui.releaseTargetDialog.branchDoesNotExistYet'),
      },
      ...(target.pushBlockedReason ? [{ label: t('ui.releaseTargetDialog.pushUnavailable'), value: target.pushBlockedReason }] : []),
    ],
    irreversible: true,
    consequences: t('ui.releaseTargetDialog.withoutPushingTheReleaseExcludesTheLocal'),
    confirmLabel: target.canPush ? t('ui.releaseTargetDialog.pushAndCreateRelease') : t('ui.releaseTargetDialog.createWithoutPushing'),
    onConfirm: () => continueWith(target.canPush ? 'push-local' : 'remote'),
    secondaryActionLabel: target.canPush && target.canReleaseRemote ? t('ui.releaseTargetDialog.createWithoutPushing') : undefined,
    onSecondaryAction: target.canPush && target.canReleaseRemote ? () => continueWith('remote') : undefined,
    onCancel: cancel,
  };
}
