import { handleNativeRequest } from '../handleNativeRequest';
import type { UpdaterManager } from '../updaterManager';
import { IpcChannel } from '../../../src/types/ipcContract';
import { openRecoveryUpdater } from '../recoveryUpdater';

type RegisterUpdaterHandlersDeps = {
  updaterManager: UpdaterManager;
};

export function registerUpdaterHandlers({ updaterManager }: RegisterUpdaterHandlersDeps): void {
  handleNativeRequest(IpcChannel.UpdaterOpenRecovery, () => openRecoveryUpdater());
  handleNativeRequest(IpcChannel.UpdaterGetStatus, async () => {
    return updaterManager.getStatus();
  });

  handleNativeRequest(IpcChannel.UpdaterCheck, async () => {
    return updaterManager.checkForAppUpdates();
  });

  handleNativeRequest(IpcChannel.UpdaterRunOneClick, async () => {
    return updaterManager.runOneClickUpdate();
  });

  handleNativeRequest(IpcChannel.UpdaterDownload, async () => {
    return updaterManager.downloadAvailableUpdate();
  });

  handleNativeRequest(IpcChannel.UpdaterInstall, async () => {
    return updaterManager.installDownloadedUpdate();
  });
}
