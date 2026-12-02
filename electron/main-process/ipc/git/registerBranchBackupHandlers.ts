import { handleNativeRequest } from '../../handleNativeRequest';
import { getLocale } from '../../../../src/shared/languages';
import { nativeText, NativeMessageError } from '../../../../src/shared/nativeTranslation';
import * as path from 'node:path';
import { BrowserWindow, dialog } from 'electron';
import type { BranchBackupService } from '../../../git/BranchBackupService';
import { branchGitFailure } from '../../../git/RepositoryHeadService';
import { IpcChannel } from '../../../../src/types/ipcContract';
import type { BranchBackupRemoval, BranchBackupSelection } from '../../../../src/shared/ipc/branchRecovery';
import { readSettings } from '../../settingsStore';

export function registerBranchBackupHandlers(backups: BranchBackupService) {
  const respond = async <T>(operation: () => Promise<T>) => {
    try {
      return { success: true as const, data: await operation() };
    } catch (error) {
      return branchGitFailure(error);
    }
  };

  handleNativeRequest(IpcChannel.StorageBranchBackups, () => respond(() => backups.overview()));
  handleNativeRequest(IpcChannel.StorageBranchBackupDirectory, (event) =>
    respond(async () => {
      const language = readSettings().language;
      const options = {
        title: nativeText(language, 'backup.chooseDirectory'),
        properties: ['openDirectory', 'createDirectory'] as ('openDirectory' | 'createDirectory')[],
      };
      const window = BrowserWindow.fromWebContents(event.sender);
      const result = await (window ? dialog.showOpenDialog(window, options) : dialog.showOpenDialog(options));
      return result.canceled || !result.filePaths[0] ? backups.overview() : backups.chooseDirectory(result.filePaths[0]);
    }),
  );
  handleNativeRequest(IpcChannel.StorageBranchBackupDefaultDirectory, () => respond(() => backups.resetDirectory()));
  handleNativeRequest(IpcChannel.StorageBranchBackupEnabled, (_event, enabled: unknown) =>
    respond(async () => {
      if (typeof enabled !== 'boolean') throw new NativeMessageError('backend.branchBackup.invalidBackupSetting');
      return backups.enable(enabled);
    }),
  );
  handleNativeRequest(IpcChannel.StorageBranchBackupSelection, (_event, selection: Partial<BranchBackupSelection> | undefined) =>
    respond(async () => {
      if (typeof selection?.automatic !== 'boolean' || (selection.repoPath !== undefined && !absolutePath(selection.repoPath))) {
        throw new NativeMessageError('backend.branchBackup.chooseLocalRepositoriesAutomaticBackup');
      }
      return backups.setSelection({ automatic: selection.automatic, repoPath: selection.repoPath });
    }),
  );
  handleNativeRequest(IpcChannel.StorageBranchBackupNow, (_event, repoPath: unknown) =>
    respond(async () => {
      if (!absolutePath(repoPath)) throw new NativeMessageError('backend.branchBackup.chooseRegisteredLocalRepository');
      return backups.backupNow(repoPath);
    }),
  );
  handleNativeRequest(IpcChannel.StorageBranchBackupRemove, (event, selection: Partial<BranchBackupRemoval> | undefined) =>
    respond(async () => {
      if (typeof selection?.repositoryKey !== 'string' || (selection.versionId !== undefined && typeof selection.versionId !== 'string')) {
        throw new NativeMessageError('backend.branchBackup.chooseManagedBackupVersion');
      }
      const preview = await backups.previewRemoval({ repositoryKey: selection.repositoryKey, versionId: selection.versionId });
      const language = readSettings().language;
      const count = preview.remove.length;
      const bytes = preview.remove.reduce((sum, backup) => sum + backup.bytes, 0);
      const locale = getLocale(language);
      const size = formatBackupSize(bytes, locale);
      const date = preview.remove.length === 1 ? new Date(preview.remove[0].verifiedAt).toLocaleString(locale) : '';
      const options = {
        type: 'warning' as const,
        message: count === 1 ? nativeText(language, 'backup.removeOne') : nativeText(language, 'backup.removeMany', { count }),
        detail: [preview.repositoryPath ?? selection.repositoryKey, date, size, preview.lastVersion ? nativeText(language, 'backup.lastVersion') : '']
          .filter(Boolean)
          .join('\n'),
        buttons: [nativeText(language, 'actions.cancel'), nativeText(language, 'actions.delete')],
        defaultId: 0,
        cancelId: 0,
      };
      const window = BrowserWindow.fromWebContents(event.sender);
      const choice = await (window ? dialog.showMessageBox(window, options) : dialog.showMessageBox(options));
      return choice.response === 1 && !event.sender.isDestroyed() ? backups.remove(preview) : 0;
    }),
  );
}

const absolutePath = (value: unknown): value is string => typeof value === 'string' && !value.includes('\0') && path.isAbsolute(value);

function formatBackupSize(bytes: number, locale: string): string {
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  if (bytes < 1024) return `${format.format(bytes)} B`;
  if (bytes < 1024 ** 2) return `${format.format(bytes / 1024)} KiB`;
  return `${format.format(bytes / 1024 ** 2)} MiB`;
}
