import { handleNativeRequest } from '../handleNativeRequest';
import { nativeErrorMessage } from '../nativeMessage';
import { NativeMessageError } from '../../../src/shared/nativeTranslation';
import { BrowserWindow } from 'electron';
import * as path from 'path';
import type { GitService } from '../../GitService';
import { GitIdentityService } from '../../git/GitIdentityService';
import { redactGitSensitiveText } from '../../git/GitErrorFormatter';
import { IpcChannel } from '../../../src/types/ipcContract';
import type { GitIdentityRequest, SaveGitIdentityRequest } from '../../../src/shared/ipc/gitIdentity';
import { requireActiveRepositoryPath } from '../activeRepositoryAuthorization';
import { ensureCommitProtectionIsIdle } from '../RepositoryCommitProtection';
import { repoJobRegistry } from '../repoJobRegistry';
import { isAllowedAppNavigation, isDevelopmentRuntime } from '../security';

export function registerGitIdentityHandlers(gitService: GitService) {
  const service = new GitIdentityService(gitService.runner);
  const authorize = (event: Electron.IpcMainInvokeEvent, request: GitIdentityRequest) => {
    if (
      !event.senderFrame ||
      event.senderFrame !== event.sender.mainFrame ||
      !BrowserWindow.fromWebContents(event.sender) ||
      !isAllowedAppNavigation(event.senderFrame.url, { isDev: isDevelopmentRuntime(), mainProcessDir: path.join(__dirname, '../..') })
    )
      throw new NativeMessageError('backend.gitIdentity.gitIdentityConfigurationRequiresTrustedAppWindow');
    if (!request || !['repository', 'global'].includes(request.scope)) throw new NativeMessageError('backend.gitIdentity.chooseGitConfigurationScope');
    if (request.repoPath === null) {
      if (request.scope === 'global' && !gitService.getRepoPath()) return null;
      throw new NativeMessageError('backend.gitIdentity.repositoryContextChangedReopenGitIdentitySettings');
    }
    if (typeof request.repoPath !== 'string' || !request.repoPath.trim())
      throw new NativeMessageError('backend.gitIdentity.chooseRepositoryGlobalGitConfiguration');
    return requireActiveRepositoryPath(request.repoPath, gitService.getRepoPath(), 'git:identity');
  };
  handleNativeRequest(IpcChannel.GitGetIdentity, async (event, request: GitIdentityRequest) => {
    try {
      const repoPath = authorize(event, request),
        generation = repoJobRegistry.getGeneration();
      const data = await service.read({ ...request, repoPath });
      authorize(event, { ...request, repoPath });
      if (generation !== repoJobRegistry.getGeneration()) throw new NativeMessageError('backend.gitIdentity.repositoryChangedWhileCheckingGitIdentity');
      return { success: true, data };
    } catch (error) {
      return { success: false, error: redactGitSensitiveText(nativeErrorMessage(error)) };
    }
  });
  handleNativeRequest(IpcChannel.GitSaveIdentity, async (event, request: SaveGitIdentityRequest) => {
    try {
      const repoPath = authorize(event, request),
        generation = repoJobRegistry.getGeneration();
      if (repoPath) ensureCommitProtectionIsIdle(repoPath);
      const data = await service.save({ ...request, repoPath }, () => {
        authorize(event, { ...request, repoPath });
        if (repoPath) ensureCommitProtectionIsIdle(repoPath);
        if (generation !== repoJobRegistry.getGeneration()) throw new NativeMessageError('backend.gitIdentity.repositoryChangedGitIdentitySetupStopped');
      });
      return { success: true, data };
    } catch (error) {
      return { success: false, error: redactGitSensitiveText(nativeErrorMessage(error)) };
    }
  });
}
