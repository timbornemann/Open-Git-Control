import { useMemo } from 'react';
import { create } from 'zustand';
import { analyticsFilterKey, coversAnalyticsSections, type AnalyticsFilters, type RepositoryAnalyticsSnapshot } from '@/shared/ipc/repositoryAnalytics';
import { queryClient } from '@/data/queryClient';
import { gitClient } from '@/services/gitClient';
import { normalizeRepoPathKey } from '@/utils/repoPath';
import { readAnalyticsFilters, saveAnalyticsFilters } from './analyticsPreferences';

type WorkspaceState = {
  filters: Record<string, AnalyticsFilters>;
  snapshots: Record<string, RepositoryAnalyticsSnapshot>;
};
export const useAnalyticsWorkspace = create<WorkspaceState>(() => ({ filters: {}, snapshots: {} }));
const MAX_SNAPSHOTS = 8;
export const analyticsContextKey = (repoPath: string, filters: AnalyticsFilters) =>
  JSON.stringify([normalizeRepoPathKey(repoPath), analyticsFilterKey(filters)]);
export const reportContent = ({ savedAt: _savedAt, ...snapshot }: RepositoryAnalyticsSnapshot) => JSON.stringify(snapshot);

export function useAnalyticsFilterOptions(repoPath: string, filters: AnalyticsFilters) {
  const key = analyticsContextKey(repoPath, filters);
  const repo = normalizeRepoPathKey(repoPath);
  return useAnalyticsWorkspace(
    (state) =>
      state.snapshots[key] ??
      Object.values(state.snapshots)
        .reverse()
        .find((snapshot) => normalizeRepoPathKey(snapshot.repoPath) === repo),
  );
}

export function useAnalyticsFilters(repoPath: string) {
  const key = normalizeRepoPathKey(repoPath);
  const saved = useMemo(() => readAnalyticsFilters(repoPath), [repoPath]);
  return useAnalyticsWorkspace((state) => state.filters[key] ?? saved);
}
export function changeAnalyticsFilters(repoPath: string, filters: AnalyticsFilters) {
  const key = normalizeRepoPathKey(repoPath);
  const previous = useAnalyticsWorkspace.getState().filters[key] ?? readAnalyticsFilters(repoPath);
  if (analyticsFilterKey(previous) === analyticsFilterKey(filters)) return;
  saveAnalyticsFilters(repoPath, filters);
  useAnalyticsWorkspace.setState((state) => ({ filters: { ...state.filters, [key]: filters } }));
}
export function rememberAnalyticsSnapshot(snapshot: RepositoryAnalyticsSnapshot, source: 'disk' | 'progress' | 'result' = 'result') {
  const key = analyticsContextKey(snapshot.repoPath, snapshot.filters);
  const snapshots = useAnalyticsWorkspace.getState().snapshots;
  const previous = snapshots[key];
  if (previous) {
    if (previous === snapshot || !coversAnalyticsSections(snapshot, previous)) return;
    if (source === 'disk' && coversAnalyticsSections(previous, snapshot)) return;
    if ((source === 'progress' || previous.savedAt === snapshot.savedAt) && reportContent(previous) === reportContent(snapshot)) return;
  }
  const recent = { ...snapshots };
  delete recent[key];
  recent[key] = snapshot;
  if (Object.keys(recent).length > MAX_SNAPSHOTS) delete recent[Object.keys(recent)[0]];
  useAnalyticsWorkspace.setState({ snapshots: recent });
}

/** Navigation and repository preloading share a disk read. Only a live refresh runs Git. */
export async function readSavedAnalyticsSnapshot(repoPath: string, filters = readAnalyticsFilters(repoPath)) {
  const key = analyticsContextKey(repoPath, filters);
  const saved = useAnalyticsWorkspace.getState().snapshots[key];
  if (saved?.sections.includes('blame')) return saved;
  const result = await queryClient.fetchQuery({
    queryKey: ['analytics-disk', key],
    staleTime: 0,
    gcTime: 0,
    queryFn: () => gitClient.getRepositoryAnalyticsSnapshot({ repoPath, filters }),
  });
  if (!result.success || !result.data || analyticsContextKey(result.data.repoPath, result.data.filters) !== key) return null;
  rememberAnalyticsSnapshot(result.data, 'disk');
  return result.data;
}
