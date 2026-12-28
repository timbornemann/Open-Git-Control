import { useEffect, useState } from 'react';
import { skipToken, useQueries } from '@tanstack/react-query';
import { queryClient } from '@/data/queryClient';
import { RepositoryActivityCoordinator, type RepositoryActivityMetadata } from '@/data/repositoryActivityCoordinator';
import { repositoryActivityKey, type RepositoryActivityResult } from '@/data/repositoryActivityCache';
import { normalizeRepoPathKey } from '@/utils/repoPath';
import { repoName } from '@/components/local-repositories/localRepositorySelectors';

export type RepositoryActivityEntry = {
  path: string;
  name: string;
  pinned: boolean;
  changeCount: number | null;
  checkedAt: number | null;
  failed: boolean;
};
const EMPTY_METADATA: RepositoryActivityMetadata = {};

export function useRepositoryActivity(
  repositories: string[],
  activeRepo: string | null,
  restoring: boolean,
  metadata: RepositoryActivityMetadata = EMPTY_METADATA,
): RepositoryActivityEntry[] {
  const [coordinator] = useState(() => new RepositoryActivityCoordinator());
  useEffect(() => {
    coordinator.start();
    return () => coordinator.dispose();
  }, [coordinator]);
  useEffect(() => coordinator.setRepositories(repositories, activeRepo, !restoring, metadata), [coordinator, repositories, activeRepo, restoring, metadata]);
  const queries = useQueries(
    { queries: repositories.map((path) => ({ queryKey: repositoryActivityKey(path), queryFn: skipToken, enabled: false })) },
    queryClient,
  );
  return repositories
    .flatMap((path, index): RepositoryActivityEntry[] => {
      const query = queries[index];
      const result = query.data as RepositoryActivityResult | undefined;
      const pinned = metadata[path]?.pinned === true;
      const summary =
        result?.success &&
        Number.isSafeInteger(result.data.changeCount) &&
        result.data.changeCount >= 0 &&
        normalizeRepoPathKey(result.data.repoPath) === normalizeRepoPathKey(path)
          ? result.data
          : null;
      if (!pinned && !summary?.changeCount) return [];
      return [{ path, name: repoName(path), pinned, changeCount: summary?.changeCount ?? null, checkedAt: summary?.checkedAt ?? null, failed: query.isError }];
    })
    .sort((a, b) => (b.changeCount ?? 0) - (a.changeCount ?? 0) || a.name.localeCompare(b.name) || a.path.localeCompare(b.path));
}
