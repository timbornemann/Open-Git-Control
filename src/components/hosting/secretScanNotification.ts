import type { CatalogTranslateFn } from '@/i18n';
import type { SecretScanProgressDto, SecretScanPushScopeDto } from '@/types/secretScan';
import type { NotificationMessage } from '@/types/notifications';

export function secretScanFallbackDetail(scope: SecretScanPushScopeDto | undefined, t: CatalogTranslateFn): string | undefined {
  if (!scope?.fallbackReasons.length) return undefined;
  const remaining = scope.fallbackReasons.length - 1;
  return `${t('ui.secretScanNotification.fullHistoryScan')}: ${scope.fallbackReasons[0]}${remaining ? t('ui.secretScanNotification.remainingMoreExplanationsInCheckDetails', { remaining }) : ''}`;
}

/** Percentage describes the known commit pass; setup and validation stay indeterminate. */
export function secretScanNotification(
  scan: SecretScanProgressDto | undefined,
  t: CatalogTranslateFn,
  locale: string,
): Pick<NotificationMessage, 'msg' | 'detail' | 'progress'> {
  const phase = scan?.phase ?? 'preparing';
  const messages: Record<SecretScanProgressDto['phase'], string> = {
    preparing: t('ui.secretScanNotification.preparingSecretScan'),
    staged: t('ui.secretScanNotification.secretScanCheckingStagedChanges'),
    history: t('ui.secretScanNotification.secretScanCheckingCommits'),
    tags: t('ui.secretScanNotification.secretScanCheckingTagCommits'),
    lfs: t('ui.secretScanNotification.secretScanCheckingLfsContent'),
    verifying: t('ui.secretScanNotification.secretScanFinalChecks'),
    complete: t('ui.secretScanNotification.secretScanCompleted'),
  };
  const count = (value: number) => value.toLocaleString(locale);
  const lines = scan
    ? t('ui.secretScanNotification.checkedLinesLinesChecked', { checkedLines: count(scan.checkedLines), total: scan.checkedLines })
    : undefined;
  const total = scan?.totalCommits ?? 0;
  const knownTotal = (phase === 'history' || phase === 'tags') && total > 0;
  const completed = Math.min(total, Math.max(0, scan?.processedCommits ?? 0));
  const scope = scan?.pushScope;
  const scopeDetail =
    scope?.totalCommits === 0
      ? t('ui.secretScanNotification.noNewCommitsHistoryScanSkipped')
      : scope
        ? t('ui.secretScanNotification.totalCommitsCommitsToCheckAcrossEndpointCountPush', {
            totalCommits: count(scope.totalCommits),
            endpointCount: count(scope.endpointCount),
          })
        : undefined;
  const counts = knownTotal
    ? t('ui.secretScanNotification.countCount2CommitsLines', { count: count(completed), count2: count(total), total, lines: String(lines) })
    : lines;
  const fallback = secretScanFallbackDetail(scope, t);
  return {
    msg: messages[phase],
    detail:
      [
        counts,
        scan?.reusedCommits
          ? t('ui.secretScanNotification.reusedCommitsPreparedCommitChecksReused', { reusedCommits: count(scan.reusedCommits), total: scan.reusedCommits })
          : undefined,
        scopeDetail,
        fallback,
      ]
        .filter(Boolean)
        .join('\n') || undefined,
    progress: {
      label: knownTotal ? t('ui.secretScanNotification.commitScanProgress') : t('ui.secretScanNotification.secretScanProgress'),
      value: knownTotal ? Math.floor((completed / total) * 100) : phase === 'complete' ? 100 : null,
    },
  };
}
