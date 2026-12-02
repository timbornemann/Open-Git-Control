import { handleNativeRequest } from '../handleNativeRequest';
import { nativeErrorMessage } from '../nativeMessage';
import { NativeMessageError } from '../../../src/shared/nativeTranslation';
import { app, BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import * as path from 'node:path';
import type { GitService } from '../../GitService';
import { RepositoryAnalyticsService } from '../../analytics/RepositoryAnalyticsService';
import type { AnalyticsRequest, AnalyticsDetailRequest } from '../../../src/shared/ipc/repositoryAnalytics';
import { IpcChannel } from '../../../src/types/ipcContract';
import { beginReadRequest } from '../readRequests';
import { requireActiveRepositoryPath } from '../activeRepositoryAuthorization';
import { repoJobRegistry } from '../repoJobRegistry';
import { isAllowedAppNavigation, isDevelopmentRuntime } from '../security';

export function registerRepositoryAnalyticsHandlers(gitService: GitService): RepositoryAnalyticsService {
  const service = new RepositoryAnalyticsService(gitService, path.join(app.getPath('userData'), 'repository-analytics'));
  const controllers = new Map<number, AbortController>();
  const authorize = (event: IpcMainInvokeEvent, repoPath: string, channel: string) => {
    if (
      !event.senderFrame ||
      event.senderFrame !== event.sender.mainFrame ||
      !BrowserWindow.fromWebContents(event.sender) ||
      !isAllowedAppNavigation(event.senderFrame.url, { isDev: isDevelopmentRuntime(), mainProcessDir: path.join(__dirname, '../..') })
    )
      throw new NativeMessageError('backend.repositoryAnalytics.analyticsRequiresTrustedAppWindow');
    return requireActiveRepositoryPath(repoPath, gitService.getRepoPath(), channel);
  };
  handleNativeRequest(IpcChannel.GitAnalyticsSnapshot, async (event, request: AnalyticsRequest) => {
    let read: ReturnType<typeof beginReadRequest> | undefined, job: ReturnType<typeof repoJobRegistry.begin> | undefined;
    try {
      const repoPath = authorize(event, request.repoPath, IpcChannel.GitAnalyticsSnapshot);
      read = beginReadRequest(event, request.readRequest);
      job = repoJobRegistry.begin(repoPath);
      const data = await service.snapshot({ ...request, repoPath });
      read.signal.throwIfAborted();
      job.ensureActive();
      authorize(event, repoPath, IpcChannel.GitAnalyticsSnapshot);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: nativeErrorMessage(error) };
    } finally {
      read?.finish();
      job?.complete();
    }
  });
  handleNativeRequest(IpcChannel.GitAnalyticsRefresh, async (event, request: AnalyticsRequest) => {
    let read: ReturnType<typeof beginReadRequest> | undefined, job: ReturnType<typeof repoJobRegistry.begin> | undefined;
    let controller: AbortController | undefined;
    const closed = () => controller?.abort();
    try {
      const repoPath = authorize(event, request.repoPath, IpcChannel.GitAnalyticsRefresh);
      controllers.get(event.sender.id)?.abort();
      controller = new AbortController();
      controllers.set(event.sender.id, controller);
      read = beginReadRequest(event, request.readRequest);
      job = repoJobRegistry.begin(repoPath);
      event.sender.once('destroyed', closed);
      const signal = AbortSignal.any([controller.signal, read.signal, job.signal]);
      const data = await service.refresh({ ...request, repoPath }, signal, (progress) => {
        if (signal.aborted || gitService.getRepoPath() !== repoPath || event.sender.isDestroyed()) {
          controller?.abort();
          return;
        }
        event.sender.send(IpcChannel.GitAnalyticsProgress, progress);
      });
      signal.throwIfAborted();
      job.ensureActive();
      authorize(event, repoPath, IpcChannel.GitAnalyticsRefresh);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: nativeErrorMessage(error) };
    } finally {
      read?.finish();
      job?.complete();
      event.sender.removeListener('destroyed', closed);
      if (controllers.get(event.sender.id) === controller) controllers.delete(event.sender.id);
    }
  });
  handleNativeRequest(IpcChannel.GitAnalyticsDetails, async (event, request: AnalyticsDetailRequest) => {
    try {
      return { success: true, data: service.details({ ...request, repoPath: authorize(event, request.repoPath, IpcChannel.GitAnalyticsDetails) }) };
    } catch (error) {
      return { success: false, error: nativeErrorMessage(error) };
    }
  });
  return service;
}
