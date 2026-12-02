import { handleNativeRequest } from '../handleNativeRequest';
import { nativeErrorMessage } from '../nativeMessage';
import { IpcChannel } from '../../../src/types/ipcContract';
import type { UserNotesManager } from '../UserNotesManager';

export function registerUserNotesHandlers(manager: UserNotesManager): void {
  handleNativeRequest(IpcChannel.UserNotesGetStatus, () => manager.getStatus());
  handleNativeRequest(IpcChannel.UserNotesCheck, () => manager.check());
  handleNativeRequest(IpcChannel.UserNotesAcknowledge, (_event, identities) => manager.acknowledge(identities));
  handleNativeRequest(IpcChannel.UserNotesGetNote, async (_event, identity) => {
    try {
      return { success: true, data: await manager.getNote(identity) };
    } catch (error) {
      return { success: false, error: nativeErrorMessage(error) };
    }
  });
}
