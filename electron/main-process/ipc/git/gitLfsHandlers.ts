import { handleNativeRequest } from '../../handleNativeRequest';
import { nativeErrorMessage, nativeMessage } from '../../nativeMessage';
import { randomUUID } from 'node:crypto';
import type { GitService } from '../../../GitService';
import { GitLfsService } from '../../../git/GitLfsService';
import type { GitLfsStatusRequest, TrackWithGitLfsRequest } from '../../../../src/shared/ipc/gitLfs';
import { IpcChannel } from '../../../../src/types/ipcContract';
import { requireActiveRepositoryPath } from '../../activeRepositoryAuthorization';
import { repoJobRegistry } from '../../repoJobRegistry';
import { emitJobEvent } from '../jobEvents';
import { redactGitSensitiveText } from '../../../git/GitErrorFormatter';
import { beginReadRequest } from '../../readRequests';
import type { ReadRequest } from '../../../../src/shared/cache/resource';

export function registerGitLfsHandlers(gitService: GitService, ensureWriteAllowed: (repoPath: string) => void): void {
  const service = new GitLfsService(gitService.runner);
  handleNativeRequest(IpcChannel.GitGetLfsStatus, async (event, input: GitLfsStatusRequest, readRequest?: ReadRequest) => {
    const request = beginReadRequest(event, readRequest);
    try {
      const repoPath = requireActiveRepositoryPath(input?.repoPath, gitService.getRepoPath(), IpcChannel.GitGetLfsStatus);
      return { success: true, data: await service.getStatus({ ...input, repoPath }, request.signal) };
    } catch (error) {
      return { success: false, error: redactGitSensitiveText(String(error instanceof Error ? nativeErrorMessage(error) : error)) };
    } finally {
      request.finish();
    }
  });
  handleNativeRequest(IpcChannel.GitTrackWithLfs, async (event, input: TrackWithGitLfsRequest) => {
    const id = randomUUID();
    let job: ReturnType<typeof repoJobRegistry.begin> | undefined;
    let repoPath = '';
    const report = (status: 'start' | 'progress' | 'done' | 'failed' | 'cancelled', message?: string) =>
      emitJobEvent(event.sender, { id, operation: IpcChannel.GitTrackWithLfs, status, message, details: { repoPath }, timestamp: Date.now() });
    try {
      repoPath = requireActiveRepositoryPath(input?.repoPath, gitService.getRepoPath(), IpcChannel.GitTrackWithLfs);
      ensureWriteAllowed(repoPath);
      job = repoJobRegistry.begin(repoPath);
      report('start', input.staging === 'none' ? nativeMessage('output.gitLfs.addingGitLFSRule') : nativeMessage('output.gitLfs.preparingFilesGitLFS'));
      const data = await service.track(
        { ...input, repoPath },
        () => {
          job!.ensureActive();
          requireActiveRepositoryPath(repoPath, gitService.getRepoPath(), IpcChannel.GitTrackWithLfs);
          ensureWriteAllowed(repoPath);
        },
        job.signal,
        (completed, total) => report('progress', nativeMessage('output.gitLfs.gitLFSCompletedTotalFilesPrepared', { completed, total })),
      );
      report('done');
      return { success: true, data };
    } catch (error) {
      const message = redactGitSensitiveText(nativeErrorMessage(error));
      report(job?.signal.aborted ? 'cancelled' : 'failed', message);
      return { success: false, error: message };
    } finally {
      job?.complete();
    }
  });
}
