import type { CatalogTranslateFn } from '@/i18n';
import type { HostingCapabilities, HostingProvider } from '@/types/hostingDtos';

const ciLabels: Record<HostingProvider, string> = {
  github: 'GitHub Actions',
  forgejo: 'Forgejo Actions',
  gitlab: 'GitLab CI/CD',
  'bitbucket-cloud': 'Bitbucket Pipelines',
  'bitbucket-data-center': 'CI / build status',
};

export function hostingRepositoryLabels(provider: HostingProvider | undefined, capabilities: HostingCapabilities | null | undefined, t: CatalogTranslateFn) {
  const releases = capabilities?.releases ?? (provider === 'bitbucket-cloud' ? 'downloads' : provider === 'bitbucket-data-center' ? 'tags' : 'native');
  return {
    changes: capabilities?.changeRequestLabel ?? (provider === 'gitlab' ? t('ui.hostingLabels.mergeRequests') : t('ui.hostingLabels.pullRequests')),
    ci: capabilities?.ciLabel ?? (provider === 'bitbucket-data-center' ? t('ui.hostingLabels.ciBuildStatus') : provider ? ciLabels[provider] : 'CI'),
    releases: releases === 'downloads' ? t('ui.hostingLabels.tagsDownloads') : releases === 'tags' ? t('ui.hostingLabels.tagsNotes') : 'Releases',
  };
}
