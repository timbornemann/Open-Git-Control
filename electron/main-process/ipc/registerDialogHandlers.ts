import { handleNativeRequest } from '../handleNativeRequest';
import { nativeMessage } from '../nativeMessage';
import { dialog, type WebContents } from 'electron';
import type { GitService } from '../../GitService';
import { IpcChannel } from '../../../src/types/ipcContract';
import { clearSelectedFileGrants, grantSelectedFiles, grantSelectedProjectParentDirectory } from '../fileAccessGrant';

type RegisterDialogHandlersDeps = {
  gitService: GitService;
};

const grantCleanupRegistrations = new Set<number>();

const ensureGrantCleanup = (sender: WebContents): void => {
  if (grantCleanupRegistrations.has(sender.id)) return;
  grantCleanupRegistrations.add(sender.id);
  sender.once('destroyed', () => {
    clearSelectedFileGrants(sender.id);
    grantCleanupRegistrations.delete(sender.id);
  });
};

export function registerDialogHandlers({ gitService }: RegisterDialogHandlersDeps): void {
  handleNativeRequest(IpcChannel.DialogOpenDirectory, async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openDirectory'],
    });
    if (canceled) {
      return null;
    }

    const selectedPath = filePaths[0];
    if (!selectedPath) return null;
    let isRepo = false;
    let repositoryPath = selectedPath;
    try {
      await gitService.runCommandAtPath(selectedPath, ['rev-parse', '--is-inside-work-tree']);
      isRepo = true;
      repositoryPath = await gitService.resolveRepositoryPathAsync(selectedPath);
    } catch {
      isRepo = false;
    }

    return { path: repositoryPath, isRepo };
  });

  handleNativeRequest(IpcChannel.DialogSelectDirectory, async (event) => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: nativeMessage('dialogs.cloneDestination'),
    });
    if (canceled) return null;
    const selectedPath = filePaths[0];
    if (!selectedPath) return null;
    ensureGrantCleanup(event.sender);
    grantSelectedProjectParentDirectory(event.sender.id, selectedPath);
    return selectedPath;
  });

  handleNativeRequest(IpcChannel.DialogSelectProjectParentDirectory, async (event) => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory'],
      title: nativeMessage('dialogs.projectParent'),
      buttonLabel: nativeMessage('dialogs.chooseLocation'),
    });
    if (canceled) return null;
    const selectedPath = filePaths[0];
    if (!selectedPath) return null;
    ensureGrantCleanup(event.sender);
    grantSelectedProjectParentDirectory(event.sender.id, selectedPath);
    return selectedPath;
  });

  handleNativeRequest(IpcChannel.DialogSelectFiles, async (event) => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      title: nativeMessage('dialogs.selectFiles'),
    });
    if (canceled) return null;
    ensureGrantCleanup(event.sender);
    grantSelectedFiles(event.sender.id, filePaths);
    return filePaths;
  });
}
