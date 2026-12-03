import type { CatalogTranslateFn } from '@/i18n';
import type { GitDiagnostic } from '@/shared/git/gitDiagnostic';
import { redactGitCredentials } from '@/shared/git/redaction';
import { formatGitFailureMessage } from '@/utils/gitFailure';
import type { validateGithubReleaseInput } from '@/utils/githubReleaseValidation';

type ReleaseValidation = ReturnType<typeof validateGithubReleaseInput>;

/** Once the push succeeds, a failed release still leaves commits on the remote. */
export function formatReleaseGitFailure(gitError: GitDiagnostic, t: CatalogTranslateFn, message: string | undefined, code: unknown): string {
  if (code !== 'RELEASE_PUSHED_UNCONFIRMED') return formatGitFailureMessage(gitError, t, message);
  if (gitError.kind === 'unknown' && !gitError.output && gitError.exitCode === null && message) return redactGitCredentials(message);
  return t('native.github.release.pushedUnconfirmed', { message: formatGitFailureMessage(gitError, t) });
}

export const getReleaseValidationErrorMessage = (validation: ReleaseValidation, t: (key: string) => string): string | null => {
  if (validation.valid) return null;
  if (validation.errors.tagName === 'release.validation.tagRequired') return t('generated.components.releasecreator.tag_name_must_not_be_empty_370b7b0d');
  if (validation.errors.tagName === 'release.validation.tagInvalid') {
    return t('generated.components.releasecreator.tag_name_contains_invalid_characters_or_whitespace_ca817c36');
  }
  if (validation.errors.releaseName === 'release.validation.nameRequired') {
    return t('generated.components.layout.sidebar.githubconnectedcontent.release_name_must_not_be_empty_453809c9');
  }
  return t('generated.components.releasecreator.release_name_is_too_short_min_3_chars_c39377d1');
};

export const getCreateReleaseErrorMessage = (errorText: string, t: (key: string) => string): string => {
  const normalized = errorText.toLowerCase();
  if (normalized.includes('tag existiert bereits') || normalized.includes('already_exists')) {
    return t('generated.components.layout.workflows.usereleaseworkflow.this_tag_already_exists_choose_a_different_tag_or_use_th_31f19d6a');
  }
  if (normalized.includes('berechtigung') || normalized.includes('permission') || normalized.includes('forbidden')) {
    return t('generated.components.layout.workflows.usereleaseworkflow.missing_repository_permission_check_token_scopes_and_rep_695cc307');
  }
  if (normalized.includes('targetcommitish') || normalized.includes('target_commitish')) {
    return t('generated.components.layout.workflows.usereleaseworkflow.target_branch_commit_is_invalid_please_verify_branch_or_0f08d8ef');
  }
  return errorText || t('generated.components.layout.workflows.usereleaseworkflow.could_not_create_release_7ed5aef0');
};

export const getReleaseAssetErrorMessage = (errorText: string, t: CatalogTranslateFn): string => {
  switch (errorText) {
    case 'RELEASE_ASSET_OWNER_REPOSITORY_REQUIRED':
      return t('ui.releaseWorkflowMessages.ownerAndRepositoryAreRequired');
    case 'RELEASE_ASSET_RELEASE_ID_REQUIRED':
      return t('ui.releaseWorkflowMessages.aValidReleaseIdIsRequired');
    case 'RELEASE_ASSET_FILE_PATH_REQUIRED':
      return t('ui.releaseWorkflowMessages.aReleaseAssetMustBeSelected');
    case 'RELEASE_ASSET_FILE_NOT_AUTHORIZED':
      return t('ui.releaseWorkflowMessages.releaseAssetsMustFirstBeSelectedThrough');
    case 'RELEASE_ASSET_TARGET_NOT_AUTHORIZED':
      return t('ui.releaseWorkflowMessages.theTargetReleaseWasNotCreatedIn');
    case 'RELEASE_ASSET_REPOSITORY_NOT_ACTIVE':
      return t('ui.releaseWorkflowMessages.theAssociatedRepositoryIsNoLongerActive');
    case 'RELEASE_ASSET_NAME_REQUIRED':
      return t('ui.releaseWorkflowMessages.aReleaseAssetNameIsRequired');
    case 'RELEASE_ASSET_FILE_NOT_FOUND':
      return t('ui.releaseWorkflowMessages.theReleaseAssetFileWasNotFound');
    case 'RELEASE_ASSET_UPLOAD_FAILED':
      return t('ui.releaseWorkflowMessages.couldNotUploadTheReleaseAsset');
    default:
      return errorText || t('ui.releaseWorkflowMessages.couldNotUploadTheReleaseAsset');
  }
};
