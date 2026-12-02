import { handleNativeRequest } from '../../handleNativeRequest';
import { nativeMessage } from '../../nativeMessage';
import { NativeMessageError } from '../../../../src/shared/nativeTranslation';
import { beginReadRequest } from '../../readRequests';
import type { ReadRequest } from '../../../../src/shared/cache/resource';
import { type IpcMainInvokeEvent } from 'electron';
import type { GitHubService } from '../../../GitHubService';
import type { AppSettings } from '../../../settings';
import type { GitHubRepositoryDto } from '../../../../src/types/githubDtos';
import { IpcChannel } from '../../../../src/types/ipcContract';
import { readSavedGithubTokenWithHost } from '../../secureStore';
import { readGithubCatalogCache, saveGithubCatalogCache } from '../../githubCatalogCache';
import { githubReadFailure, assertGithubAuthenticated, getGithubApiErrorDetails, toErrorMessage } from './githubHandlerUtils';

type RegisterGithubRepositoryHandlersDeps = {
  githubService: GitHubService;
  readSettingsWithMigration: () => AppSettings;
};

export function registerGithubRepositoryHandlers({ githubService, readSettingsWithMigration }: RegisterGithubRepositoryHandlersDeps): void {
  handleNativeRequest(IpcChannel.GithubGetCatalogSnapshot, async () => {
    const configuredHost = githubService.normalizeHost(readSettingsWithMigration().githubHost);
    const snapshot = readGithubCatalogCache(configuredHost, githubService.isAuthenticated() ? githubService.getUsername() : null);
    const savedToken = readSavedGithubTokenWithHost();
    const hasBoundSession = githubService.isAuthenticated() && githubService.getHost() === configuredHost;
    const hasSavedSession = Boolean(savedToken && (savedToken.host || 'github.com') === configuredHost);
    if (!hasBoundSession && !hasSavedSession) return { success: true, data: null };
    return { success: true, data: snapshot };
  });

  handleNativeRequest(IpcChannel.GithubSaveCatalogSnapshot, async (_event: IpcMainInvokeEvent, repos: GitHubRepositoryDto[]) => {
    const authError = assertGithubAuthenticated(githubService);
    if (authError) return authError;
    if (!Array.isArray(repos)) return { success: false, error: nativeMessage('backend.githubRepository.invalidRepositoryList') };
    try {
      const saved = await saveGithubCatalogCache(githubService.getHost(), githubService.getUsername() || '', repos);
      return { success: true, data: { savedAt: saved.savedAt } };
    } catch (error) {
      return githubReadFailure(error, nativeMessage('backend.githubRepository.repositorySnapshotCouldNotSaved'));
    }
  });
  handleNativeRequest(
    IpcChannel.GithubGetRepos,
    async (_event: IpcMainInvokeEvent, params: { page?: number; perPage?: number; search?: string; readRequest?: ReadRequest } = {}) => {
      const authError = assertGithubAuthenticated(githubService);
      if (authError) return authError;

      const request = beginReadRequest(_event, params.readRequest);
      try {
        const repos = await githubService.getMyRepositories(params.page, params.perPage, params.search || '', ...(params.readRequest ? [request.signal] : []));
        return { success: true, data: repos };
      } catch (error: unknown) {
        return githubReadFailure(error, nativeMessage('backend.githubRepository.repositoriesCouldNotLoaded'));
      } finally {
        request.finish();
      }
    },
  );

  handleNativeRequest(IpcChannel.GithubGetRepository, async (_event: IpcMainInvokeEvent, params: { owner: string; repo: string }) => {
    const authError = assertGithubAuthenticated(githubService);
    if (authError) return authError;

    const owner = String(params?.owner || '').trim();
    const repo = String(params?.repo || '').trim();
    if (!owner || !repo) {
      return { success: false, error: nativeMessage('backend.gitHubRepository.ownerAndRepositoryRequired') };
    }

    try {
      const repository = await githubService.getRepository(owner, repo);
      return { success: true, data: repository };
    } catch (error: unknown) {
      return githubReadFailure(error, nativeMessage('backend.githubRepository.repositoryCouldNotLoaded'));
    }
  });

  handleNativeRequest(IpcChannel.GithubGetBranches, async (_event: IpcMainInvokeEvent, params: { owner: string; repo: string }) => {
    const authError = assertGithubAuthenticated(githubService);
    if (authError) return authError;
    try {
      return { success: true, data: await githubService.getBranches(params.owner, params.repo) };
    } catch (error) {
      return githubReadFailure(error, nativeMessage('backend.githubRepository.branchesCouldNotLoaded'));
    }
  });

  handleNativeRequest(
    IpcChannel.GithubGetBranchesPage,
    async (event: IpcMainInvokeEvent, params: { owner: string; repo: string; page: number; readRequest?: ReadRequest }) => {
      const authError = assertGithubAuthenticated(githubService);
      if (authError) return authError;
      const request = beginReadRequest(event, params?.readRequest);
      try {
        if (!params?.owner || !params.repo) throw new NativeMessageError('backend.gitHubRepository.ownerAndRepositoryRequired');
        return { success: true, data: await githubService.getBranchesPage(params.owner, params.repo, params.page, request.signal) };
      } catch (error) {
        return githubReadFailure(error, nativeMessage('backend.githubRepository.branchesCouldNotLoaded'));
      } finally {
        request.finish();
      }
    },
  );

  handleNativeRequest(IpcChannel.GithubCreateRepo, async (_event: IpcMainInvokeEvent, params: { name: string; description: string; isPrivate: boolean }) => {
    const authError = assertGithubAuthenticated(githubService);
    if (authError) return authError;

    const name = (params?.name || '').trim();
    if (!name) {
      return { success: false, error: nativeMessage('backend.githubRepository.repositoryNameRequired') };
    }

    try {
      const repo = await githubService.createRepository(name, params?.description || '', Boolean(params?.isPrivate));
      return { success: true, data: repo };
    } catch (error: unknown) {
      const message = toErrorMessage(error, nativeMessage('backend.githubRepository.failedCreateRepository'));
      return { success: false, error: message };
    }
  });

  handleNativeRequest(
    IpcChannel.GithubCreateRepoWithReadme,
    async (_event: IpcMainInvokeEvent, params: { name: string; description: string; isPrivate: boolean }) => {
      const authError = assertGithubAuthenticated(githubService);
      if (authError) return authError;
      const name = String(params?.name || '').trim();
      if (!name) return { success: false, error: nativeMessage('backend.githubRepository.repositoryNameRequireddetail9') };
      try {
        return { success: true, data: await githubService.createRepositoryWithReadme(name, String(params.description || ''), Boolean(params.isPrivate)) };
      } catch (error) {
        return githubReadFailure(error, nativeMessage('backend.githubRepository.repositoryCouldNotCreated'));
      }
    },
  );

  handleNativeRequest(
    IpcChannel.GithubForkRepo,
    async (
      _event: IpcMainInvokeEvent,
      params: {
        owner: string;
        repo: string;
        name?: string;
        defaultBranchOnly?: boolean;
      },
    ) => {
      const authError = assertGithubAuthenticated(githubService);
      if (authError) return authError;

      const owner = String(params?.owner || '').trim();
      const repo = String(params?.repo || '').trim();
      const name = String(params?.name || '').trim();

      if (!owner || !repo) {
        return { success: false, error: nativeMessage('backend.gitHubRepository.ownerAndRepositoryRequired') };
      }

      try {
        const fork = await githubService.forkRepository(owner, repo, {
          name: name || undefined,
          defaultBranchOnly: typeof params?.defaultBranchOnly === 'boolean' ? params.defaultBranchOnly : undefined,
        });
        return { success: true, data: fork };
      } catch (error: unknown) {
        const { status, apiMessage, message } = getGithubApiErrorDetails(error);
        const fallback = message || nativeMessage('output.githubRepository.failedForkRepository');

        if (status === 404) {
          return { success: false, error: nativeMessage('backend.githubRepository.repositoryNotFoundNoPermissionForkIt') };
        }
        if (status === 403) {
          return { success: false, error: nativeMessage('backend.githubRepository.forkingForbiddenRepositoryMissingTokenScope') };
        }
        if (status === 422 && /already exists/i.test(`${fallback} ${apiMessage}`)) {
          return { success: false, error: nativeMessage('backend.githubRepository.forkAlreadyExistsRepository') };
        }
        return { success: false, error: apiMessage || fallback };
      }
    },
  );
}
