import { handleNativeRequest } from '../../handleNativeRequest';
import { nativeMessage } from '../../nativeMessage';
import { NativeMessageError } from '../../../../src/shared/nativeTranslation';
import { type IpcMainInvokeEvent } from 'electron';
import { createHash } from 'node:crypto';
import type { GitService } from '../../../GitService';
import { IpcChannel } from '../../../../src/types/ipcContract';
import type { ReadRequest } from '../../../../src/shared/cache/resource';
import { countPorcelainChanges } from '../../../../src/shared/git/porcelainStatus';
import { repositoryPathKey } from '../../activeRepositoryAuthorization';
import { beginReadRequest } from '../../readRequests';
import { branchGitFailure, type RepositoryHeadService } from '../../../git/RepositoryHeadService';

type Dependencies = { gitService: Pick<GitService, 'getRepoPath' | 'runner'>; readStoredRepoPaths: () => string[]; heads?: RepositoryHeadService };

export function registerRepositoryActivityHandler({ gitService, readStoredRepoPaths, heads }: Dependencies) {
  handleNativeRequest(IpcChannel.GitRepositoryChangeSummary, async (event: IpcMainInvokeEvent, requestedPath: unknown, readRequest?: ReadRequest) => {
    const request = beginReadRequest(event, readRequest);
    const deadline = new AbortController();
    const timeout = setTimeout(() => deadline.abort(), 10_000);
    const signal = AbortSignal.any([request.signal, deadline.signal]);
    try {
      if (typeof requestedPath !== 'string' || !requestedPath.trim()) throw new NativeMessageError('backend.git.repositoryPathRequired');
      const requestedKey = repositoryPathKey(requestedPath);
      const activePath = gitService.getRepoPath();
      const repoPath = [activePath, ...readStoredRepoPaths()].find((candidate) => candidate && repositoryPathKey(candidate) === requestedKey);
      if (!repoPath) throw new NativeMessageError('backend.repositoryActivityHandler.requestedRepositoryNotOpenRepository');
      const run = (args: string[]) => gitService.runner.run(repoPath, ['--no-optional-locks', ...args], { signal, requestedKind: 'background' });
      // Async even on a cold repository; never select it or run full snapshot/stat work.
      const bare = (await run(['rev-parse', '--is-bare-repository'])).trim() === 'true';
      const options = { signal, requestedKind: 'background' as const };
      if (bare) await heads?.read(repoPath, options);
      const raw = bare
        ? ''
        : heads
          ? (await heads.status(repoPath, options)).status
          : await run(['status', '--porcelain=v1', '-z', '--untracked-files=all', '--ignore-submodules=none']);
      signal.throwIfAborted();
      return {
        success: true,
        data: { repoPath, changeCount: countPorcelainChanges(raw), checkedAt: Date.now(), statusFingerprint: createHash('sha256').update(raw).digest('hex') },
      };
    } catch (error) {
      return deadline.signal.aborted
        ? { success: false, error: nativeMessage('backend.repositoryActivityHandler.repositoryStatusCheckTimedOut') }
        : branchGitFailure(error);
    } finally {
      clearTimeout(timeout);
      request.finish();
    }
  });
}
