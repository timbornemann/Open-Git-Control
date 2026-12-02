import type { CatalogTranslateFn } from '@/i18nCore';
import type { GitMergeMode } from '@/types/git';

export function mergeModePresentation(mode: GitMergeMode, t: CatalogTranslateFn): { label: string; description: string } {
  if (mode === 'noFf')
    return {
      label: t('utils.mergeMode.noFf.label'),
      description: t('utils.mergeMode.noFf.description'),
    };
  if (mode === 'squash')
    return {
      label: t('utils.mergeMode.squash.label'),
      description: t('utils.mergeMode.squash.description'),
    };
  if (mode === 'ffOnly')
    return {
      label: t('utils.mergeMode.ffOnly.label'),
      description: t('utils.mergeMode.ffOnly.description'),
    };
  return {
    label: t('utils.mergeMode.default.label'),
    description: t('utils.mergeMode.default.description'),
  };
}
