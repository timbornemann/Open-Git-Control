import type { CatalogTranslateFn } from '@/i18n';
import type { ConfirmDialogState } from '@/components/layout/layoutTypes';
import type { GitHubCreateReleaseParamsDto, GitHubReleaseTargetDto } from '@/types/githubDtos';

export function emptyReleaseNotesDialog(
  params: GitHubCreateReleaseParamsDto,
  t: CatalogTranslateFn,
  confirm: () => Promise<void>,
  cancel: () => void,
): ConfirmDialogState {
  const releaseMode = params.draft
    ? t('generated.components.layout.sidebar.repogithubactionscontent.draft_4fc4eecc')
    : t('generated.components.layout.workflows.usereleaseworkflow.published_adbe9c8a');

  return {
    variant: 'confirm',
    title: params.draft
      ? t('generated.components.layout.workflows.usereleaseworkflow.create_draft_release_without_notes_248f5d5f')
      : t('generated.components.layout.workflows.usereleaseworkflow.publish_release_without_notes_280a3a1c'),
    message: params.draft
      ? t('generated.components.layout.workflows.usereleaseworkflow.this_draft_release_has_no_release_notes_do_you_still_wan_6a9f65c2')
      : t('generated.components.layout.workflows.usereleaseworkflow.this_release_has_no_release_notes_do_you_really_want_to_43efa5f1'),
    contextItems: [
      { label: t('generated.components.layout.cloneprogressmodal.repository_3c2e75cb'), value: `${params.owner}/${params.repo}` },
      { label: t('generated.components.layout.hooks.userepositorydomain.tag_d509084a'), value: params.tagName.trim() },
      { label: t('generated.components.layout.workflows.usereleaseworkflow.name_605563c5'), value: params.releaseName.trim() },
      { label: t('generated.components.layout.apimcpsettingspanel.status_b853ab43'), value: releaseMode },
    ],
    irreversible: false,
    consequences: t('generated.components.layout.workflows.usereleaseworkflow.the_github_release_will_be_created_without_a_description_0c5b5547'),
    confirmLabel: params.draft
      ? t('generated.components.layout.workflows.usereleaseworkflow.create_without_notes_b0c349a2')
      : t('generated.components.layout.workflows.usereleaseworkflow.publish_without_notes_7e45885a'),
    onConfirm: confirm,
    onCancel: cancel,
  };
}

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
