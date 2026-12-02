import { ipcMain } from 'electron';
import { CatalogError } from '../../src/shared/catalogTranslation';
import { nativeErrorMessage } from './nativeMessage';

/** Electron serializes rejected invoke handlers using only the exception's message. */
function rethrowForRenderer(error: unknown): never {
  if (error instanceof CatalogError) {
    const message = nativeErrorMessage(error);
    if (message !== error.message) throw new Error(message, { cause: error });
  }
  throw error;
}

export const handleNativeRequest: typeof ipcMain.handle = (channel, handler) => {
  ipcMain.handle(channel, (...args) => {
    try {
      const result = handler(...args);
      return result instanceof Promise ? result.catch(rethrowForRenderer) : result;
    } catch (error) {
      return rethrowForRenderer(error);
    }
  });
};
