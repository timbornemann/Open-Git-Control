import { handleNativeRequest } from '../handleNativeRequest';
import { nativeErrorMessage } from '../nativeMessage';
import { NativeMessageError } from '../../../src/shared/nativeTranslation';
import { BrowserWindow, dialog } from 'electron';
import * as path from 'path';
import type { GitService } from '../../GitService';
import type { RepositoryLocationRequest } from '../../../src/shared/ipc/repositoryLocation';
import { IpcChannel } from '../../../src/types/ipcContract';
import { RepositoryLocationService } from '../RepositoryLocationService';
import { repositoryPathKey } from '../activeRepositoryAuthorization';
import { repoJobRegistry } from '../repoJobRegistry';
import { isAllowedAppNavigation, isDevelopmentRuntime } from '../security';
import { redactGitSensitiveText } from '../../git/GitErrorFormatter';
import { ensureCommitProtectionIsIdle } from '../RepositoryCommitProtection';

export function registerRepositoryLocationHandlers(
  gitService: GitService,
  service = new RepositoryLocationService(gitService.runner),
  relocated?: (oldPath: string) => Promise<void>,
) {
  const handle = (channel: IpcChannel, select: boolean) => {
    handleNativeRequest(channel, async (event, request: RepositoryLocationRequest) => {
      try {
        if (
          !event.senderFrame ||
          event.senderFrame !== event.sender.mainFrame ||
          !BrowserWindow.fromWebContents(event.sender) ||
          !isAllowedAppNavigation(event.senderFrame.url, { isDev: isDevelopmentRuntime(), mainProcessDir: path.join(__dirname, '../..') })
        )
          throw new NativeMessageError('backend.repositoryLocation.repositoryRecoveryRequiresTrustedAppWindow');
        if (!request || typeof request.repoPath !== 'string' || !path.isAbsolute(request.repoPath))
          throw new NativeMessageError('backend.repositoryLocation.chooseSavedRepository');
        const generation = repoJobRegistry.getGeneration();
        const current = () => {
          const active = gitService.getRepoPath();
          if (!active || repositoryPathKey(active) !== repositoryPathKey(request.repoPath) || repoJobRegistry.getGeneration() !== generation)
            throw new NativeMessageError('backend.repositoryLocation.activeRepositoryChangedRepositoryRecoveryStopped');
          ensureCommitProtectionIsIdle(active);
        };
        current();
        if (!select) return { success: true, data: await service.recheck(request.repoPath, current) };
        const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender)!, { properties: ['openDirectory'] });
        current();
        if (result.canceled || !result.filePaths[0]) return { success: true, data: null };
        const root = await service.relocate(request.repoPath, result.filePaths[0], current);
        if (repositoryPathKey(root) !== repositoryPathKey(request.repoPath))
          await relocated?.(request.repoPath).catch((error) => console.warn('[storage-maintenance] Relocation cache invalidation:', error));
        return { success: true, data: root };
      } catch (error) {
        return { success: false, error: redactGitSensitiveText(nativeErrorMessage(error)) };
      }
    });
  };
  handle(IpcChannel.ReposRecheck, false);
  handle(IpcChannel.ReposSelectLocation, true);
}
