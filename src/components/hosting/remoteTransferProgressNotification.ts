import type { CatalogTranslateFn } from '@/i18n';
import type { RemoteTransferProgressDto } from '@/types/remoteTransferProgress';
import type { NotificationMessage } from '@/types/notifications';

export function remoteTransferProgressNotification(
  transfer: RemoteTransferProgressDto,
  t: CatalogTranslateFn,
  locale: string,
): Pick<NotificationMessage, 'msg' | 'detail' | 'progress'> {
  const { phase, remote } = transfer;
  if (phase === 'publishing')
    return {
      msg: t('ui.remoteTransferProgressNotification.gitPushRemote', { remote }),
      detail: t('ui.remoteTransferProgressNotification.publishingCommitsAndBranchesWaitingForThe'),
      progress: { value: null, label: t('ui.remoteTransferProgressNotification.gitPushInProgress') },
    };
  const count = (value: number) => value.toLocaleString(locale);
  const bytes = (value: number) => {
    const unit = Math.min(4, Math.max(0, Math.floor(Math.log10(Math.max(1, value)) / 3)));
    const amount = Math.round((value / 1000 ** unit) * 10) / 10;
    return t('native.byteSize.' + ['B', 'KB', 'MB', 'GB', 'TB'][unit], { value: count(amount) });
  };
  const hasBytes = transfer.totalBytes !== undefined && transfer.totalBytes > 0 && transfer.processedBytes !== undefined;
  const value = hasBytes && phase === 'lfs-upload' ? Math.min(99, Math.max(0, Math.floor((transfer.processedBytes! / transfer.totalBytes!) * 100))) : null;
  const objects =
    transfer.totalObjects !== undefined && transfer.processedObjects !== undefined
      ? t('ui.remoteTransferProgressNotification.processedObjectsTotalObjectsLfsObjectsProcessed', {
          count: transfer.totalObjects,
          processedObjects: count(transfer.processedObjects),
          totalObjects: count(transfer.totalObjects),
        })
      : undefined;
  return {
    msg:
      phase === 'lfs-finalizing'
        ? t('ui.remoteTransferProgressNotification.finalizingLfsRemote', { remote })
        : t('ui.remoteTransferProgressNotification.lfsUploadRemote', { remote }),
    detail: [
      objects,
      hasBytes && phase === 'lfs-upload'
        ? `${bytes(transfer.processedBytes!)} / ${bytes(transfer.totalBytes!)}${phase === 'lfs-upload' && transfer.speed ? ` · ${transfer.speed}` : ''}`
        : undefined,
      t('ui.remoteTransferProgressNotification.objectsAlreadyOnTheServerAreIncluded'),
    ]
      .filter(Boolean)
      .join('\n'),
    progress: { value, label: t('ui.remoteTransferProgressNotification.lfsPhaseProgress') },
  };
}
