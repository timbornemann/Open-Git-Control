import type { CatalogTranslateFn } from '@/i18n';
export function aiNotesRequirement(
  values: {
    available: boolean;
    submitting: boolean;
    generating: boolean;
    published: boolean;
    loading: boolean;
    repository: boolean;
    contextMatches: boolean;
    hasTag: boolean;
    commits: number;
  },
  t: CatalogTranslateFn,
): string | null {
  if (values.available || values.submitting || values.generating) return null;
  if (values.published) return t('ui.releaseActionRequirements.thisReleaseHasAlreadyBeenCreated');
  if (values.loading) return t('ui.releaseActionRequirements.commitHistoryIsStillLoading');
  if (!values.repository) return t('ui.releaseActionRequirements.chooseAHostingTargetFirst');
  if (!values.contextMatches) return t('ui.releaseActionRequirements.refreshHistoryForTheSelectedTarget');
  if (!values.hasTag) return t('ui.releaseActionRequirements.enterAVersionTagFirst');
  if (!values.commits) return t('ui.releaseActionRequirements.thisTargetHasNoNewCommitsFor');
  return null;
}
