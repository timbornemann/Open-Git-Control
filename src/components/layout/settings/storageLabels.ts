import type { CatalogTranslateFn } from '@/i18n';
import type { StorageCategory } from '@/shared/ipc/storageMaintenance';
export function storageCategoryLabel(category: StorageCategory, t: CatalogTranslateFn): string {
  const labels: Record<StorageCategory, string> = {
    previews: 'ui.storageLabels.previews',
    analytics: 'ui.storageLabels.repositoryAnalytics',
    statistics: 'ui.storageLabels.commitStatistics',
    http: 'ui.storageLabels.httpCache',
    code: 'ui.storageLabels.codeCaches',
    auxiliary: 'ui.storageLabels.hostingLogosGraphicsCaches',
    metadata: 'ui.storageLabels.repositoryAssociations',
    temporary: 'ui.storageLabels.temporaryWorkFiles',
    protected: 'ui.storageLabels.protectedAppData',
    unknown: 'ui.storageLabels.unknownUnclearData',
    updates: 'ui.storageLabels.updateInstallers',
    recovery: 'ui.storageLabels.recoveryJournalsBackupReferences',
  };
  return t(labels[category]);
}
export function storageReasonLabel(reason: string, t: CatalogTranslateFn): string {
  const reasons: Record<string, string> = {
    missing: 'ui.storageLabels.repositoryMissingObservationPeriodIsRunning',
    unreachable: 'ui.storageLabels.driveOrFolderUnreachableMissingPeriodReset',
    invalid: 'ui.storageLabels.invalidGitStructureNoAutomaticRemoval',
    'git-unavailable': 'ui.storageLabels.gitUnavailableMissingPeriodReset',
    'missing-90-days': 'ui.storageLabels.repositoryConfirmedMissingFor90Days',
    'in-use-or-recovery': 'ui.storageLabels.activeUseOrRequiredReference',
    'open-recovery-operation': 'ui.storageLabels.openOrUnclearRecoveryOperation',
    'completed-recovery-operation': 'ui.storageLabels.completedRecoveryBackupExplicitRemovalOnly',
    'cache-unused': 'ui.storageLabels.cacheUnusedFor30Days',
    'cache-budget': 'ui.storageLabels.cacheBudgetExceeded',
    'cache-cleared': 'ui.storageLabels.rebuildableCacheCleared',
    'cache-location-changed': 'ui.storageLabels.cacheInvalidAfterRepositoryRelocation',
    'return-period-expired': 'ui.storageLabels.n30DayReturnPeriodExpired',
    'in-use': 'ui.storageLabels.activeWriterOrReaderDeferred',
    'in-use-or-unsupported': 'ui.storageLabels.activeOrUnsupportedFormatPreserved',
    'changed-during-inspection': 'ui.storageLabels.changedDuringInspectionDeferred',
    'unsupported-format': 'ui.storageLabels.damagedOrUnsupportedFormatPreserved',
    'unrecognized-data': 'ui.storageLabels.unknownDataPreserved',
    'redirected-path': 'ui.storageLabels.symlinkOrJunctionPreserved',
    'inventory-failed': 'ui.storageLabels.storageAreaCouldNotBeReadPreserved',
    'metadata-unreadable': 'ui.storageLabels.associationFileUnreadableCleanupBlocked',
    'active-temporary-workspace': 'ui.storageLabels.temporaryWorkActiveOrRetentionPeriodRunning',
  };
  return reasons[reason] ? t(reasons[reason]) : reason;
}
export function formatStorageBytes(bytes: number, locale: string, t: CatalogTranslateFn): string {
  const unit = bytes < 1024 ? 0 : bytes < 1024 ** 2 ? 1 : bytes < 1024 ** 3 ? 2 : 3;
  const precision = [0, 1, 1, 2][unit];
  return t('native.byteSize.' + ['B', 'KiB', 'MiB', 'GiB'][unit], {
    value: (bytes / 1024 ** unit).toLocaleString(locale, { minimumFractionDigits: precision, maximumFractionDigits: precision }),
  });
}
