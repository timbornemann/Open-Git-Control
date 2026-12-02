import { handleNativeRequest } from '../main-process/handleNativeRequest';
import { nativeMessage, nativeErrorMessage } from '../main-process/nativeMessage';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import { IpcChannel } from '../../src/types/ipcContract';
import { isSystemToolId, type InstallSystemToolRequest } from '../../src/shared/ipc/systemTools';
import { isAllowedAppNavigation } from '../main-process/security';
import { systemToolsService, type SystemToolsService } from './SystemToolsService';

export function registerSystemToolsHandlers(options: { isDev: boolean; mainProcessDir: string }, service: SystemToolsService = systemToolsService): () => void {
  const trusted = (event: IpcMainInvokeEvent) =>
    Boolean(
      event.senderFrame &&
      event.senderFrame === event.sender.mainFrame &&
      BrowserWindow.fromWebContents(event.sender) &&
      isAllowedAppNavigation(event.senderFrame.url, options),
    );
  const requireTrusted = (event: IpcMainInvokeEvent) => {
    if (!trusted(event)) throw new NativeMessageError('backend.systemTools.systemToolsAvailableOnlyTrustedAppWindow');
  };
  handleNativeRequest(IpcChannel.AppSystemToolsStatus, (event) => {
    requireTrusted(event);
    return service.snapshot();
  });
  handleNativeRequest(IpcChannel.AppSystemToolsRecheck, (event) => {
    requireTrusted(event);
    return service.recheck();
  });
  handleNativeRequest(IpcChannel.AppSystemToolInstall, async (event, request: InstallSystemToolRequest) => {
    if (!trusted(event)) return { success: false, error: nativeMessage('backend.systemTools.toolInstallationAvailableOnlyTrustedAppWindow') };
    if (!request || !isSystemToolId(request.toolId) || Object.keys(request).some((key) => key !== 'toolId' && key !== 'acceptAgreements'))
      return { success: false, error: nativeMessage('backend.systemTools.invalidSystemToolInstallationRequest') };
    try {
      return { success: true, data: await service.install(request) };
    } catch (error) {
      return { success: false, error: nativeErrorMessage(error) };
    }
  });
  const send = (channel: IpcChannel, value: unknown) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed() && isAllowedAppNavigation(window.webContents.getURL(), options)) window.webContents.send(channel, value);
    }
  };
  const stopStatus = service.onStatus((status) => send(IpcChannel.AppSystemToolsChanged, status));
  const stopInstall = service.onInstall((event) => send(IpcChannel.AppSystemToolInstallation, event));
  return () => {
    stopStatus();
    stopInstall();
  };
}
