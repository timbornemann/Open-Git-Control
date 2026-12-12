import { gitFailureResult } from '../../gitFailureResult';
import { handleNativeRequest } from '../../handleNativeRequest';
import { nativeMessage } from '../../nativeMessage';
import { NativeMessageError } from '../../../../src/shared/nativeTranslation';
import { beginReadRequest } from '../../readRequests';
import type { ReadRequest } from '../../../../src/shared/cache/resource';
import type { FileHistoryOptionsDto } from '../../../../src/shared/ipc/fileHistory';
import { type IpcMainInvokeEvent, type WebContents } from 'electron';
import type { CommitStatsPriority, CommitStatsService } from '../../../CommitStatsService';
import type { GitService } from '../../../GitService';
import type { WorkingTreeService } from '../../../WorkingTreeService';
import { BranchHeadError, branchGitFailure, RepositoryHeadService } from '../../../git/RepositoryHeadService';
import { IpcChannel } from '../../../../src/types/ipcContract';
import { parseFileBlame, parseFileHistory, parseStashList } from '../../parsing';
import { requireActiveRepositoryPath } from '../../activeRepositoryAuthorization';
import { registerWorkingTreeWatchHandlers } from './registerWorkingTreeWatchHandlers';

type RegisterGitHistoryHandlersDeps = {
  gitService: GitService;
  commitStatsService: CommitStatsService;
  workingTreeService: WorkingTreeService;
  heads?: Pick<RepositoryHeadService, 'read'>;
};

export function registerGitHistoryHandlers({
  gitService,
  commitStatsService,
  workingTreeService,
  heads = new RepositoryHeadService(gitService.runner),
}: RegisterGitHistoryHandlersDeps): () => void {
  const resetWatches = registerWorkingTreeWatchHandlers(gitService);
  const isUnborn = async (repoPath: string) => (await heads.read(repoPath, { requestedKind: 'interactive' })).kind === 'unborn';
  const commitStatsSubscribers = new Set<WebContents>();
  commitStatsService.onUpdate((update) => {
    for (const webContents of commitStatsSubscribers) {
      if (webContents.isDestroyed?.()) {
        commitStatsSubscribers.delete(webContents);
        continue;
      }
      webContents.send(IpcChannel.GitCommitStats, update);
    }
  });

  handleNativeRequest(
    IpcChannel.GitCommitLogPage,
    async (event: IpcMainInvokeEvent, params: { repoPath?: unknown; limit?: unknown; offset?: unknown; scope?: unknown; readRequest?: ReadRequest } = {}) => {
      const request = beginReadRequest(event, params.readRequest);
      try {
        const limit = Math.max(1, Math.min(500, Math.floor(Number(params.limit) || 100)));
        const offset = Math.max(0, Math.floor(Number(params.offset) || 0));
        const scope = params.scope === 'head' ? 'head' : 'all';
        const repoPath = requireActiveRepositoryPath(params.repoPath, gitService.getRepoPath(), IpcChannel.GitCommitLogPage);
        // A visible graph must survive concurrent detail reads. Only preloads
        // yield to foreground work; request cancellation still stops both kinds.
        const readKind = !params.readRequest || params.readRequest.priority === 'visible' ? 'interactive' : 'background';
        request.signal.throwIfAborted();

        const readHead = () => heads.read(repoPath, { signal: request.signal, requestedKind: readKind });
        const head = await readHead();
        request.signal.throwIfAborted();
        if (head.kind === 'unborn') {
          return {
            success: true,
            data: {
              raw: '',
              hasMore: false,
              stats: {},
              repoPath,
            },
          };
        }

        // The active ref can change after the initial probe, while Git reads the log or its decorations.
        const diagnoseHistoryFailure = async (error: unknown): Promise<never> => {
          if (request.signal.aborted || (error instanceof Error && error.name === 'AbortError')) throw error;
          try {
            await readHead();
          } catch (problem) {
            request.signal.throwIfAborted();
            if (problem instanceof BranchHeadError) throw problem;
          }
          throw error;
        };
        const raw = await gitService.history.getLog(limit + 1, scope === 'all', offset, repoPath, request.signal, readKind).catch(diagnoseHistoryFailure);
        request.signal.throwIfAborted();
        // eslint-disable-next-line no-control-regex -- Git log records are NUL/unit-separator delimited.
        const hashes = [...raw.matchAll(/(?:^|\x00)([0-9a-f]{7,64})\x1f/gi)].map((match) => match[1]);
        const hasMore = hashes.length > limit;
        const visibleHashes = hashes.slice(0, limit);
        const [stats, refs] = await Promise.all([
          commitStatsService.getCachedStats(visibleHashes, repoPath),
          gitService.history.getGraphRefs(repoPath, request.signal, readKind, head.oid).catch(diagnoseHistoryFailure),
        ]);
        request.signal.throwIfAborted();
        return {
          success: true,
          data: {
            raw,
            hasMore,
            stats,
            repoPath,
            refs,
          },
        };
      } catch (error: unknown) {
        return branchGitFailure(error);
      } finally {
        request.finish();
      }
    },
  );

  handleNativeRequest(
    IpcChannel.GitRequestCommitStats,
    async (event: IpcMainInvokeEvent, hashes: unknown, requestedPriority: unknown, requestedRepoPath?: unknown) => {
      try {
        commitStatsSubscribers.add(event.sender);
        const normalizedHashes = Array.isArray(hashes) ? hashes.map((hash) => String(hash || '')).slice(0, 500) : [];
        const priority: CommitStatsPriority =
          requestedPriority === 'selected' || requestedPriority === 'visible' || requestedPriority === 'background' ? requestedPriority : 'background';
        const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitRequestCommitStats);
        const data = await commitStatsService.requestStats(normalizedHashes, priority, repoPath);
        return { success: true, data };
      } catch (error: unknown) {
        return gitFailureResult(error);
      }
    },
  );

  handleNativeRequest(IpcChannel.GitWorkingTreeStatus, async (event: IpcMainInvokeEvent, requestedRepoPath?: unknown, readRequest?: ReadRequest) => {
    const request = beginReadRequest(event, readRequest);
    try {
      const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitWorkingTreeStatus);
      return {
        success: true,
        data: await workingTreeService.getStatus(
          repoPath,
          request.signal,
          readRequest?.priority && readRequest.priority !== 'visible' ? 'background' : 'interactive',
        ),
      };
    } catch (error: unknown) {
      return branchGitFailure(error);
    } finally {
      request.finish();
    }
  });

  handleNativeRequest(IpcChannel.GitWorkingTreeSnapshot, async (event: IpcMainInvokeEvent, requestedRepoPath?: unknown, readRequest?: ReadRequest) => {
    const request = beginReadRequest(event, readRequest);
    try {
      const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitWorkingTreeSnapshot);
      return { success: true, data: await workingTreeService.getSnapshot(repoPath, request.signal) };
    } catch (error: unknown) {
      return branchGitFailure(error);
    } finally {
      request.finish();
    }
  });

  handleNativeRequest(
    IpcChannel.GitWorkingTreeStats,
    async (event: IpcMainInvokeEvent, snapshotId: unknown, requestedRepoPath?: unknown, readRequest?: ReadRequest) => {
      const request = beginReadRequest(event, readRequest);
      try {
        const normalizedId = String(snapshotId || '').trim();
        if (!normalizedId) throw new NativeMessageError('backend.gitHistory.snapshotIDRequired');
        const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitWorkingTreeStats);
        return { success: true, data: await workingTreeService.getStats(normalizedId, repoPath, request.signal) };
      } catch (error: unknown) {
        return branchGitFailure(error);
      } finally {
        request.finish();
      }
    },
  );

  handleNativeRequest(
    IpcChannel.GitFileBlameRange,
    async (
      _event: unknown,
      filePath: unknown,
      commitHash: unknown,
      startLine: unknown,
      lineCount: unknown,
      requestedRepoPath?: unknown,
      requestedSource?: unknown,
    ) => {
      try {
        commitStatsService.interruptBackgroundWork();
        const normalizedPath = String(filePath ?? '');
        if (!normalizedPath) throw new NativeMessageError('backend.gitHistory.filePathRequired');
        const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitFileBlameRange);
        const normalizedCommitHash = String(commitHash || '').trim() || undefined;
        if (requestedSource !== undefined && requestedSource !== 'staged' && requestedSource !== 'unstaged') {
          throw new NativeMessageError('backend.gitHistory.invalidBlameSource');
        }
        if (requestedSource === 'staged' && normalizedCommitHash) throw new NativeMessageError('backend.gitHistory.stagedBlameCannotTargetCommit');
        if (requestedSource !== 'staged' && !normalizedCommitHash && (await isUnborn(repoPath))) return { success: true, data: [] };
        const raw =
          requestedSource === 'staged'
            ? await gitService.history.getStagedFileBlameRange(normalizedPath, Number(startLine), Number(lineCount), repoPath)
            : await gitService.history.getFileBlameRange(normalizedPath, normalizedCommitHash, Number(startLine), Number(lineCount), repoPath);
        return { success: true, data: parseFileBlame(raw) };
      } catch (error: unknown) {
        return branchGitFailure(error);
      }
    },
  );

  handleNativeRequest(IpcChannel.GitStashes, async (_event: unknown, requestedRepoPath?: unknown) => {
    try {
      const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitStashes);
      const raw = await gitService.runCommandAtPath(repoPath, ['stash', 'list', '--format=%gd%x1f%H%x1f%gs%x00', '--max-count=200']);
      return { success: true, data: parseStashList(raw) };
    } catch (error: unknown) {
      return gitFailureResult(error);
    }
  });

  handleNativeRequest(
    IpcChannel.GitFileHistory,
    async (_event: unknown, filePath: string, commitHash?: string, limit: number = 100, requestedRepoPath?: unknown, options?: FileHistoryOptionsDto) => {
      try {
        const normalizedPath = String(filePath ?? '');
        if (!normalizedPath) {
          return { success: false, error: nativeMessage('backend.gitFile.filePathRequired') };
        }

        const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitFileHistory);
        if (options !== undefined && (!options || typeof options !== 'object' || Array.isArray(options)))
          throw new NativeMessageError('backend.gitHistory.invalidFileHistoryOptions');
        if (options?.includeFuture !== undefined && typeof options.includeFuture !== 'boolean')
          throw new NativeMessageError('backend.gitHistory.invalidFileHistoryScope');
        if (options?.offset !== undefined && (!Number.isSafeInteger(options.offset) || options.offset < 0))
          throw new NativeMessageError('backend.gitHistory.invalidFileHistoryOffset');
        if (!commitHash && (await isUnborn(repoPath))) return { success: true, data: [] };
        const raw = await gitService.history.getFileHistory(normalizedPath, limit, commitHash, repoPath, ...(options ? [options] : []));
        return { success: true, data: parseFileHistory(raw) };
      } catch (error: unknown) {
        return branchGitFailure(error);
      }
    },
  );

  handleNativeRequest(
    IpcChannel.GitFileBlame,
    async (_event: unknown, filePath: string, commitHash?: string, requestedRepoPath?: unknown, requestedSource?: unknown) => {
      try {
        const normalizedPath = String(filePath ?? '');
        if (!normalizedPath) {
          return { success: false, error: nativeMessage('backend.gitFile.filePathRequired') };
        }

        const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitFileBlame);
        if (requestedSource !== undefined && requestedSource !== 'staged' && requestedSource !== 'unstaged') {
          throw new NativeMessageError('backend.gitHistory.invalidBlameSource');
        }
        if (requestedSource === 'staged' && commitHash) throw new NativeMessageError('backend.gitHistory.stagedBlameCannotTargetCommit');
        if (requestedSource !== 'staged' && !commitHash && (await isUnborn(repoPath))) return { success: true, data: [] };
        const raw =
          requestedSource === 'staged'
            ? await gitService.history.getStagedFileBlame(normalizedPath, repoPath)
            : await gitService.history.getFileBlame(normalizedPath, commitHash, repoPath);
        return { success: true, data: parseFileBlame(raw) };
      } catch (error: unknown) {
        return branchGitFailure(error);
      }
    },
  );

  handleNativeRequest(IpcChannel.GitGetFileTimelineData, async (_event: unknown, limit?: number, requestedRepoPath?: unknown, commitHash?: unknown) => {
    try {
      const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitGetFileTimelineData);
      if (commitHash !== undefined && (typeof commitHash !== 'string' || !/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/i.test(commitHash)))
        throw new NativeMessageError('backend.history.timelineRequiresValidCapturedCommitID');
      if (commitHash === undefined && (await isUnborn(repoPath))) return { success: true, data: [] };
      const commits = await gitService.history.getFileTimelineData(limit, repoPath, ...(commitHash === undefined ? [] : [commitHash as string]));
      return { success: true, data: commits };
    } catch (error: unknown) {
      return branchGitFailure(error);
    }
  });
  return resetWatches;
}
