import { formatTranslated } from '@/shared/formatTranslated';
import type { RemoteTransferProgressDto } from '@/types/remoteTransferProgress';
import type { NotificationMessage } from '@/types/notifications';

export function remoteTransferProgressNotification(
  transfer: RemoteTransferProgressDto,
  tr: (de: string, en: string) => string,
): Pick<NotificationMessage, 'msg' | 'detail' | 'progress'> {
  const { phase, remote } = transfer;
  if (phase === 'publishing')
    return {
      msg: formatTranslated(tr, 'Git-Push · {0}', 'Git push · {0}', remote),
      detail: tr(
        'Commits und Branches werden veröffentlicht. Warte auf die Bestätigung des Servers …',
        'Publishing commits and branches. Waiting for the server to confirm …',
      ),
      progress: { value: null, label: tr('Git-Push läuft', 'Git push in progress') },
    };
  const count = (value: number) => tr(value.toLocaleString('de-DE'), value.toLocaleString('en-US'));
  const bytes = (value: number) => {
    const unit = Math.min(4, Math.max(0, Math.floor(Math.log10(Math.max(1, value)) / 3)));
    const amount = Math.round((value / 1000 ** unit) * 10) / 10;
    return `${count(amount)} ${['B', 'KB', 'MB', 'GB', 'TB'][unit]}`;
  };
  const hasBytes = transfer.totalBytes !== undefined && transfer.totalBytes > 0 && transfer.processedBytes !== undefined;
  const value = hasBytes && phase === 'lfs-upload' ? Math.min(99, Math.max(0, Math.floor((transfer.processedBytes! / transfer.totalBytes!) * 100))) : null;
  const objects =
    transfer.totalObjects !== undefined && transfer.processedObjects !== undefined
      ? formatTranslated(
          tr,
          '{0} / {1} LFS-Objekte verarbeitet',
          '{0} / {1} LFS objects processed',
          count(transfer.processedObjects),
          count(transfer.totalObjects),
        )
      : undefined;
  return {
    msg:
      phase === 'lfs-finalizing'
        ? formatTranslated(tr, 'LFS wird abgeschlossen · {0}', 'Finalizing LFS · {0}', remote)
        : formatTranslated(tr, 'LFS-Upload · {0}', 'LFS upload · {0}', remote),
    detail: [
      objects,
      hasBytes && phase === 'lfs-upload'
        ? `${bytes(transfer.processedBytes!)} / ${bytes(transfer.totalBytes!)}${phase === 'lfs-upload' && transfer.speed ? ` · ${transfer.speed}` : ''}`
        : undefined,
      tr(
        'Bereits auf dem Server vorhandene Objekte zählen mit. Der Git-Push folgt danach.',
        'Objects already on the server are included. The Git push follows afterwards.',
      ),
    ]
      .filter(Boolean)
      .join('\n'),
    progress: { value, label: tr('Fortschritt der LFS-Phase', 'LFS phase progress') },
  };
}
