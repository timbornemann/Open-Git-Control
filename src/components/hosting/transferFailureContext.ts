import type { GitErrorContext, NotificationMessage } from '@/types/notifications';
import type { GitPushTargetResultDto } from '@/types/remoteTransfers';
import type { RemoteTransferState } from './remoteTransferState';
import type { CatalogTranslateFn } from '@/i18n';
import { formatGitDiagnostic } from '@/utils/gitFailure';
import { pushBatchMessageKey } from './hostingLabels';

export function transferFailureContext(state: RemoteTransferState, target?: GitPushTargetResultDto): GitErrorContext | undefined {
  const repoPath = target ? state.batch?.repoPath : state.intent?.repoPath;
  if (!repoPath) return undefined;
  const remote =
    target?.remoteName ?? state.failedPull?.remote ?? (state.selection.selectedRemoteNames.length === 1 ? state.selection.selectedRemoteNames[0] : undefined);
  const url = target?.url ?? (remote && state.intent?.mode !== 'push' ? state.snapshot?.remotes.find((item) => item.name === remote)?.fetchUrls[0] : undefined);
  const binding = state.preferences.bindings?.find((item) => item.remoteName === remote && item.url === url);
  return {
    repoPath,
    remote,
    url,
    ...(url ? { connectionId: binding?.credentialMode === 'system' ? null : (binding?.repository?.connectionId ?? null) } : {}),
  };
}

export function pushFailureDetails(target: GitPushTargetResultDto, t: CatalogTranslateFn): string {
  return [
    ...new Set(
      [
        target.gitError ? formatGitDiagnostic(target.gitError, t, target.message) || t('utils.gitFailure.' + target.gitError.kind) : target.message,
        ...(target.refResults?.filter((ref) => !['success', 'up-to-date'].includes(ref.status)).map((ref) => `${ref.destinationRef}: ${ref.message}`) ?? []),
      ].filter(Boolean),
    ),
  ].join('\n');
}

export function transferErrorNotificationFields(
  state: RemoteTransferState,
  message: string,
  t: CatalogTranslateFn,
): Pick<NotificationMessage, 'gitContext' | 'gitError' | 'gitErrorSummary' | 'technicalDetails'> {
  const targets = state.error ? [] : (state.batch?.targets.filter((target) => ['failed', 'rejected', 'unknown'].includes(target.status)) ?? []);
  const singleTarget = targets.length === 1 ? targets[0] : undefined;
  const details = (translate: CatalogTranslateFn) =>
    targets.map((target) => `${target.remoteName} (${target.url})\n${pushFailureDetails(target, translate)}`).join('\n\n');
  return {
    gitContext: transferFailureContext(state, singleTarget),
    gitError: state.gitError ?? singleTarget?.gitError,
    gitErrorSummary: state.batch && targets.some((target) => target.gitError) ? { messageKey: pushBatchMessageKey(state.batch), details } : undefined,
    technicalDetails: targets.length ? details(t) : state.error !== message ? state.error || undefined : undefined,
  };
}
