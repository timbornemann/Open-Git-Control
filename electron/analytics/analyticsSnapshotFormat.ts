import { createHash } from 'node:crypto';
import { realpath } from 'node:fs/promises';
import * as path from 'node:path';
import { analyticsFilterKey, type AnalyticsFilters, type RepositoryAnalyticsSnapshot } from '../../src/shared/ipc/repositoryAnalytics';
import { repositoryPathKey } from '../main-process/activeRepositoryAuthorization';

export const analyticsSnapshotFileName = (filters: AnalyticsFilters): string =>
  `snapshot-${createHash('sha256').update(analyticsFilterKey(filters)).digest('hex')}.json`;

export const analyticsRepositoryHash = (physicalPath: string): string => createHash('sha256').update(repositoryPathKey(physicalPath)).digest('hex');

export async function matchesAnalyticsRepositoryHash(repoPath: string, hash: string): Promise<boolean> {
  if (!path.isAbsolute(repoPath)) return false;
  try {
    return analyticsRepositoryHash(await realpath(repoPath)) === hash;
  } catch (error) {
    // A removed repository can still own its cache under its recorded physical path.
    return (error as NodeJS.ErrnoException).code === 'ENOENT' && analyticsRepositoryHash(repoPath) === hash;
  }
}

export function isAnalyticsSnapshot(value: unknown): value is RepositoryAnalyticsSnapshot {
  if (!value || typeof value !== 'object' || 'version' in value) return false;
  const snapshot = value as RepositoryAnalyticsSnapshot;
  return Boolean(
    typeof snapshot.id === 'string' &&
    typeof snapshot.repoPath === 'string' &&
    snapshot.filters &&
    typeof snapshot.filters === 'object' &&
    !Array.isArray(snapshot.filters) &&
    Array.isArray(snapshot.hotspots) &&
    Array.isArray(snapshot.warnings) &&
    Array.isArray(snapshot.contributors) &&
    Array.isArray(snapshot.authors) &&
    Array.isArray(snapshot.refs) &&
    Array.isArray(snapshot.tags) &&
    Array.isArray(snapshot.periods) &&
    Array.isArray(snapshot.calendar) &&
    Array.isArray(snapshot.coupling) &&
    Array.isArray(snapshot.directories) &&
    Array.isArray(snapshot.sections) &&
    Number.isFinite(snapshot.totals?.commits) &&
    Array.isArray(snapshot.project?.languages) &&
    Array.isArray(snapshot.project?.ownership) &&
    Number.isFinite(snapshot.savedAt),
  );
}
