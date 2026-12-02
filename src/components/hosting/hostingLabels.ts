import type { HostingCapabilities, HostingProvider } from '@/types/hostingDtos';

const ciLabels: Record<HostingProvider, string> = {
  github: 'GitHub Actions',
  forgejo: 'Forgejo Actions',
  gitlab: 'GitLab CI/CD',
  'bitbucket-cloud': 'Bitbucket Pipelines',
  'bitbucket-data-center': 'CI / build status',
};

export function hostingRepositoryLabels(
  provider: HostingProvider | undefined,
  capabilities: HostingCapabilities | null | undefined,
  tr: (de: string, en: string) => string,
) {
  const releases = capabilities?.releases ?? (provider === 'bitbucket-cloud' ? 'downloads' : provider === 'bitbucket-data-center' ? 'tags' : 'native');
  const changes = capabilities?.changeRequestLabel ?? (provider === 'gitlab' ? 'Merge Requests' : 'Pull Requests');
  const ci = capabilities?.ciLabel ?? (provider ? ciLabels[provider] : 'CI');
  return {
    changes: tr(changes, changes),
    ci: ci === 'CI / build status' ? tr('CI / Buildstatus', 'CI / build status') : ci,
    releases:
      releases === 'downloads'
        ? tr('Tags & Downloads', 'Tags & downloads')
        : releases === 'tags'
          ? tr('Tags & Notes', 'Tags & notes')
          : tr('Releases', 'Releases'),
  };
}
