import type { CatalogTranslateFn } from '@/i18n';
import { useCallback, useLayoutEffect, useRef } from 'react';
import { useWorkflowStore } from '@/contexts/AppStateContext';
import { useNotifications } from '@/contexts/NotificationContext';
import type { NotificationMessage } from '@/types/notifications';
import { normalizeRepoPathKey } from '@/utils/repoPath';
import { useRemoteTransferState, type RemoteTransferState } from './remoteTransferState';
import type { RemoteTransferCoordinator } from './remoteTransferCoordinator';
import { secretScanNotification, secretScanFallbackDetail } from './secretScanNotification';
import { pushFailureDetails, transferFailureContext } from './transferFailureContext';
import { remoteTransferProgressNotification } from './remoteTransferProgressNotification';

const pushOperations = new Set(['git:executePush', 'git:retryPush', 'git:planPush']);
const notificationTitle = (current: RemoteTransferState, t: CatalogTranslateFn) =>
  t('ui.useRemoteTransferNotifications.operationRepository', {
    operation:
      current.intent?.mode === 'pull'
        ? t('ui.topbarActions.pull')
        : current.intent?.mode === 'fetch'
          ? t('ui.topbarActions.fetch')
          : t('ui.topbarActions.push'),
    repository: current.intent?.repoPath.split(/[\\/]/).filter(Boolean).pop() ?? '',
  });

/** Progress and completion share one entry in the app's central queue. */
export function useRemoteTransferNotifications(coordinator: RemoteTransferCoordinator, contextKey: string, t: CatalogTranslateFn, locale: string) {
  const notifications = useNotifications();
  const state = useRemoteTransferState();
  const jobs = useWorkflowStore((s) => s.jobs);
  const translate = useRef(t);
  translate.current = t;
  const entry = useRef<{ id: number; intent: RemoteTransferState['intent']; progress: boolean; startedAt: number } | null>(null);
  const owned = useRef(new Set<number>());
  const matchesRepository = (repoPath: unknown) =>
    typeof repoPath === 'string' &&
    [state.intent?.repoPath, state.snapshot?.repoPath].some((path) => path && normalizeRepoPathKey(path) === normalizeRepoPathKey(repoPath));
  const latest = jobs.find(
    (job) =>
      (state.intent?.mode === 'push' ? pushOperations.has(job.operation) : job.operation === `git:${state.intent?.mode}`) &&
      matchesRepository(job.details?.repoPath) &&
      job.timestamp >= (entry.current?.progress && entry.current.intent === state.intent ? entry.current.startedAt : Date.now()),
  );
  const progress = latest?.message?.trim() ?? '';
  const transferProgress = state.transferStage === 'transferring' ? latest?.details?.remoteTransfer : undefined;
  const scanProgress =
    state.transferStage === 'scanning' && state.scanProgressId
      ? jobs.find(
          (job) => job.operation === 'security:secret-scan' && matchesRepository(job.details?.repoPath) && job.details?.progressId === state.scanProgressId,
        )?.details?.secretScan
      : undefined;

  const notify = useCallback(
    (message: string, isError: boolean) => {
      const current = useRemoteTransferState.getState();
      const { batch } = current;
      const cancelled = batch?.state === 'cancelled' || (!isError && Boolean(current.error));
      const completed = batch?.targets.filter((target) => ['success', 'up-to-date'].includes(target.status)).length ?? 0;
      const canOpen = Boolean(batch || current.failedPull);
      const failedTargets = current.error ? [] : (batch?.targets.filter((target) => ['failed', 'rejected', 'unknown'].includes(target.status)) ?? []);
      const notification: NotificationMessage = {
        title: notificationTitle(current, translate.current),
        msg: message,
        isError,
        kind: cancelled ? (completed ? 'warning' : 'info') : batch?.state === 'partial' ? 'warning' : isError ? 'error' : 'success',
        ...(isError && !cancelled
          ? {
              gitContext: transferFailureContext(current, failedTargets.length === 1 ? failedTargets[0] : undefined),
              technicalDetails: failedTargets.length
                ? failedTargets.map((target) => `${target.remoteName} (${target.url})\n${pushFailureDetails(target)}`).join('\n\n')
                : current.error !== message
                  ? current.error || undefined
                  : undefined,
            }
          : {}),
        detail:
          [
            batch && batch.targets.length
              ? translate.current('ui.useRemoteTransferNotifications.completedOfTargetsCountTargetsCompleted', {
                  completed,
                  targetsCount: batch.targets.length,
                })
              : undefined,
            secretScanFallbackDetail(current.scan?.pushScope, translate.current),
          ]
            .filter(Boolean)
            .join('\n') || undefined,
        // Cancelled operations expire just like ordinary informational messages.
        autoHideMs: cancelled ? (canOpen ? 6000 : 3000) : undefined,
        actions: canOpen
          ? [
              {
                label: current.failedPull
                  ? current.pullRecovery
                    ? translate.current('ui.useRemoteTransferNotifications.openBranchRecovery')
                    : translate.current('ui.useRemoteTransferNotifications.resumePull')
                  : translate.current('ui.useRemoteTransferNotifications.openTransferResult'),
                onClick: () => {
                  if (useRemoteTransferState.getState().intent === current.intent) coordinator.showResult();
                },
              },
            ]
          : undefined,
      };
      const previous = entry.current;
      const id = previous?.intent === current.intent && notifications.update(previous.id, notification) ? previous.id : notifications.publish(notification);
      owned.current.add(id);
      entry.current = { id, intent: current.intent, progress: false, startedAt: previous?.startedAt ?? Date.now() };
    },
    [coordinator, notifications],
  );

  useLayoutEffect(() => {
    if (!state.busy || !state.intent) {
      if (entry.current?.progress) {
        notifications.dismiss(entry.current.id);
        entry.current = null;
      }
      return;
    }
    const message = state.cancelling
      ? translate.current('ui.useRemoteTransferNotifications.cancellingTransfer')
      : progress ||
        (state.intent.mode === 'push'
          ? state.transferStage === 'transferring'
            ? translate.current('ui.useRemoteTransferNotifications.pushing')
            : translate.current('ui.useRemoteTransferNotifications.preparingPush')
          : translate.current('ui.useRemoteTransferNotifications.transferRunning'));
    const notification: NotificationMessage = {
      title: notificationTitle(state, translate.current),
      msg: message,
      isError: false,
      kind: 'progress',
      autoHideMs: null,
      dismissible: false,
      ...(state.transferStage === 'scanning' && !state.cancelling ? secretScanNotification(scanProgress, translate.current, locale) : {}),
      ...(transferProgress && !state.cancelling ? remoteTransferProgressNotification(transferProgress, translate.current, locale) : {}),
      actions: [{ label: translate.current('ui.common.cancel'), onClick: () => coordinator.cancel(), disabled: state.cancelling }],
    };
    const previous = entry.current;
    const id = previous?.intent === state.intent && notifications.update(previous.id, notification) ? previous.id : notifications.publish(notification);
    owned.current.add(id);
    entry.current = {
      id,
      intent: state.intent,
      progress: true,
      startedAt: previous?.progress && previous.intent === state.intent ? previous.startedAt : Date.now(),
    };
  }, [coordinator, notifications, state, progress, scanProgress, transferProgress, locale]);

  useLayoutEffect(() => {
    const ids = owned.current;
    return () => {
      ids.forEach(notifications.dismiss);
      ids.clear();
      entry.current = null;
    };
  }, [notifications, contextKey]);
  return notify;
}
