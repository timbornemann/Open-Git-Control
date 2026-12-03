import type { GitDiagnostic } from '../../../../src/shared/git/gitDiagnostic';
import { gitFailureResult } from '../../gitFailureResult';
import { handleNativeRequest } from '../../handleNativeRequest';
import { nativeErrorMessage } from '../../nativeMessage';
import { NativeMessageError } from '../../../../src/shared/nativeTranslation';
import type { GitService } from '../../../GitService';
import { CommitMessageEditService } from '../../../git/CommitMessageEditService';
import { CommitEditBlockedError } from '../../../git/commitMessageEditInspection';
import { EDIT_ID } from '../../../git/commitMessageEditJournal';
import { redactGitSensitiveText } from '../../../git/GitErrorFormatter';
import { IpcChannel } from '../../../../src/types/ipcContract';
import type { RewordCommitMessageRequest } from '../../../../src/shared/ipc/commitMessageEdit';
import type { RepoJobRegistry } from '../../repoJobRegistry';
import { requireActiveRepositoryPath } from '../../activeRepositoryAuthorization';
import { emitJobEvent } from '../jobEvents';

type Dependencies = {
  gitService: GitService;
  repoJobRegistry: RepoJobRegistry;
  beginCommitProtection: (repoPath: string) => (() => void) | null;
  ensureCommitProtectionIsIdle: (repoPath: string) => void;
};

export function registerCommitMessageEditHandlers(deps: Dependencies) {
  const service = new CommitMessageEditService(deps.gitService.runner);
  const active = new Map<string, { senderId: number; controller: AbortController }>();
  const authorize = (repo: unknown, channel: string) => requireActiveRepositoryPath(repo, deps.gitService.getRepoPath(), channel);

  handleNativeRequest(IpcChannel.GitInspectCommitMessageEdit, async (_event, request: { repoPath?: unknown; commitHash?: unknown } = {}) => {
    try {
      const repoPath = authorize(request.repoPath, IpcChannel.GitInspectCommitMessageEdit);
      deps.ensureCommitProtectionIsIdle(repoPath);
      if (typeof request.commitHash !== 'string') throw new NativeMessageError('backend.history.invalidCommitHash');
      const data = await service.inspect(repoPath, request.commitHash);
      authorize(repoPath, IpcChannel.GitInspectCommitMessageEdit);
      return { success: true, data };
    } catch (error) {
      return gitFailureResult(error);
    }
  });

  handleNativeRequest(IpcChannel.GitRewordCommitMessage, async (event, request: RewordCommitMessageRequest) => {
    let release: (() => void) | undefined;
    let finish: (() => void) | undefined;
    try {
      if (!request || typeof request.operationId !== 'string' || !EDIT_ID.test(request.operationId) || active.has(request.operationId))
        throw new NativeMessageError('backend.commitMessageEdit.invalidDuplicateCommitEditOperation');
      const repoPath = authorize(request.repoPath, IpcChannel.GitRewordCommitMessage);
      const protection = deps.beginCommitProtection(repoPath);
      if (!protection) throw new NativeMessageError('backend.commitMessageEdit.anotherProtectedCommitOperationRunning');
      release = protection;
      const job = deps.repoJobRegistry.begin(repoPath);
      const controller = new AbortController();
      const abort = () => controller.abort();
      job.signal.addEventListener('abort', abort, { once: true });
      active.set(request.operationId, { senderId: event.sender.id, controller });
      finish = () => {
        job.signal.removeEventListener('abort', abort);
        job.complete();
        active.delete(request.operationId);
      };
      const emit = (status: 'start' | 'progress' | 'done' | 'failed' | 'cancelled', message?: string, gitError?: GitDiagnostic) =>
        emitJobEvent(event.sender, {
          id: request.operationId,
          operation: IpcChannel.GitRewordCommitMessage,
          status,
          timestamp: Date.now(),
          message,
          gitError,
        });
      emit('start');
      try {
        const data = await service.reword(
          { ...request, repoPath },
          {
            signal: controller.signal,
            ensureActive: () => {
              job.ensureActive();
              controller.signal.throwIfAborted();
              authorize(repoPath, IpcChannel.GitRewordCommitMessage);
            },
            progress: (phase) => emit('progress', phase),
          },
        );
        emit('done');
        return { success: true, data };
      } catch (error) {
        const cancelled = controller.signal.aborted;
        const result = {
          ...gitFailureResult(error),
          ...(cancelled ? { cancelled: true } : {}),
          ...(error instanceof CommitEditBlockedError
            ? { block: { reason: error.reason, detail: redactGitSensitiveText(nativeErrorMessage(error.detail)) } }
            : {}),
        };
        emit(cancelled ? 'cancelled' : 'failed', result.error, result.gitError);
        return result;
      }
    } catch (error) {
      return gitFailureResult(error);
    } finally {
      finish?.();
      release?.();
    }
  });

  handleNativeRequest(IpcChannel.GitCancelCommitMessageEdit, (event, operationId: unknown) => {
    if (typeof operationId !== 'string') return false;
    const operation = active.get(operationId);
    if (!operation || operation.senderId !== event.sender.id) return false;
    operation.controller.abort();
    return true;
  });

  handleNativeRequest(IpcChannel.GitCommitMessageEditBackups, async (_event, requestedRepo: unknown) => {
    try {
      const repoPath = authorize(requestedRepo, IpcChannel.GitCommitMessageEditBackups);
      return { success: true, data: await service.backups(repoPath) };
    } catch (error) {
      return gitFailureResult(error);
    }
  });
  return service;
}
