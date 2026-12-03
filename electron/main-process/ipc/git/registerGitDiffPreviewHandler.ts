import { gitFailureResult } from '../../gitFailureResult';
import { handleNativeRequest } from '../../handleNativeRequest';
import { nativeMessage, nativeErrorMessage } from '../../nativeMessage';
import { type IpcMainInvokeEvent } from 'electron';
import type { ReadRequest } from '../../../../src/shared/cache/resource';
import { IpcChannel } from '../../../../src/types/ipcContract';
import type { GitService } from '../../../GitService';
import type { CommitStatsService } from '../../../CommitStatsService';
import { requireActiveRepositoryPath } from '../../activeRepositoryAuthorization';
import { normalizeDiffPreviewArgs } from '../../diffPreviewPolicy';
import { beginReadRequest } from '../../readRequests';

export function registerGitDiffPreviewHandler({ gitService, commitStatsService }: { gitService: GitService; commitStatsService: CommitStatsService }) {
  handleNativeRequest(
    IpcChannel.GitDiffPreview,
    async (
      event: IpcMainInvokeEvent,
      args: unknown,
      limits: { maxBytes?: unknown; maxLines?: unknown } = {},
      requestedRepoPath?: unknown,
      request?: ReadRequest,
    ) => {
      const read = beginReadRequest(event, request);
      try {
        read.signal.throwIfAborted();
        const normalizedArgs = normalizeDiffPreviewArgs(args);
        const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitDiffPreview);
        commitStatsService.interruptBackgroundWork();
        const data = await gitService.runner.getDiffPreview(
          repoPath,
          normalizedArgs,
          {
            maxBytes: Number(limits.maxBytes) || undefined,
            maxLines: Number(limits.maxLines) || undefined,
          },
          read.signal,
        );
        return { success: true, data };
      } catch (error: unknown) {
        return gitFailureResult(
          error,
          error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.gitDiffPreviewHandler.gitDiffPreviewFailed'),
        );
      } finally {
        read.finish();
      }
    },
  );
}
