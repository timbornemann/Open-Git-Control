import { handleNativeRequest } from '../../handleNativeRequest';
import { nativeMessage } from '../../nativeMessage';
import { type IpcMainInvokeEvent } from 'electron';
import type { GitHubService } from '../../../GitHubService';
import type { AppSettings } from '../../../settings';
import { IpcChannel } from '../../../../src/types/ipcContract';
import { runGithubCliOneClickLogin } from '../../githubCliAuth';
import { clearSavedGithubTokenSecurely, readSavedGithubTokenWithHost, saveGithubTokenSecurely } from '../../secureStore';
import { toErrorMessage } from './githubHandlerUtils';
import { getGithubUserFacingErrorMessage } from '../../../github/githubErrorUtils';
import { clearGithubCatalogCache, readGithubCatalogCache } from '../../githubCatalogCache';

type RegisterGithubAuthHandlersDeps = {
  githubService: GitHubService;
  readSettingsWithMigration: () => AppSettings;
};

const TOKEN_PERSIST_UNAVAILABLE =
  'OS-backed encryption is not available. The GitHub token was authenticated for this session but was not persisted and will be lost after restart.';

const persistGithubToken = (token: string, host: string): { tokenPersisted: boolean; persistWarning?: string } => {
  if (saveGithubTokenSecurely(token, host)) {
    return { tokenPersisted: true };
  }
  return { tokenPersisted: false, persistWarning: TOKEN_PERSIST_UNAVAILABLE };
};

export function registerGithubAuthHandlers({ githubService, readSettingsWithMigration }: RegisterGithubAuthHandlersDeps): void {
  let authGeneration = 0;
  let activeGithubCliLogin: AbortController | null = null;
  const beginAuthAttempt = (): number => {
    authGeneration += 1;
    return authGeneration;
  };
  const isCurrentAuthAttempt = (generation: number): boolean => generation === authGeneration;
  const serviceGeneration = (): number => githubService.getAuthenticationGeneration();
  const staleAuthError = () => ({ success: false, error: nativeMessage('github.auth.cancelled') });
  const lastAuthenticationError = (): string | undefined => {
    const message = githubService.getLastAuthenticationFailure?.()?.message;
    return message ? getGithubUserFacingErrorMessage(message, 'GitHub authentication failed.') : undefined;
  };
  const abortGithubCliLogin = (): void => {
    activeGithubCliLogin?.abort();
    activeGithubCliLogin = null;
  };

  handleNativeRequest(IpcChannel.GithubAuth, async (_event: IpcMainInvokeEvent, token: string, host?: string) => {
    const generation = beginAuthAttempt();
    const settings = readSettingsWithMigration();
    const normalizedHost = githubService.normalizeHost(host || settings.githubHost);
    const success = await githubService.authenticate(token, normalizedHost, () => isCurrentAuthAttempt(generation));
    if (!(success && isCurrentAuthAttempt(generation))) {
      return { success: false, error: isCurrentAuthAttempt(generation) ? lastAuthenticationError() : nativeMessage('github.auth.cancelled') };
    }
    const persist = persistGithubToken(token, normalizedHost);
    readGithubCatalogCache(normalizedHost, githubService.getUsername());
    return {
      success: true,
      tokenPersisted: persist.tokenPersisted,
      error: persist.persistWarning,
    };
  });

  handleNativeRequest(IpcChannel.GithubCancelAuth, async () => {
    authGeneration += 1;
    abortGithubCliLogin();
    githubService.cancelPendingAuthentication();
    return { success: true } as const;
  });

  handleNativeRequest(IpcChannel.GithubGetSavedAuthStatus, async () => {
    const savedToken = readSavedGithubTokenWithHost();
    const settings = readSettingsWithMigration();
    const normalizedHost = githubService.normalizeHost(settings.githubHost);
    return {
      hasSavedToken: Boolean(savedToken?.token && (savedToken.host ? savedToken.host === normalizedHost : normalizedHost === 'github.com')),
      authenticated: githubService.isAuthenticated(),
      username: githubService.getUsername(),
      oauthConfigured: githubService.isDeviceFlowConfigured(settings.githubOauthClientId, settings.githubHost),
    };
  });

  handleNativeRequest(IpcChannel.GithubLoginWithSavedToken, async () => {
    const generation = beginAuthAttempt();
    const savedToken = readSavedGithubTokenWithHost();
    if (!savedToken?.token) {
      githubService.logout();
      return { success: false, authenticated: false, username: null };
    }

    const settings = readSettingsWithMigration();
    const normalizedHost = githubService.normalizeHost(settings.githubHost);
    if (savedToken.host && savedToken.host !== normalizedHost) {
      githubService.logout();
      return {
        success: false,
        authenticated: false,
        username: null,
        error: nativeMessage('github.auth.hostMismatch'),
      };
    }
    if (!savedToken.host && normalizedHost !== 'github.com') {
      clearSavedGithubTokenSecurely();
      githubService.logout();
      return {
        success: false,
        authenticated: false,
        username: null,
        error: nativeMessage('github.auth.legacyHost'),
      };
    }

    const success = await githubService.authenticate(savedToken.token, normalizedHost, () => isCurrentAuthAttempt(generation));
    if (!isCurrentAuthAttempt(generation)) {
      return { success: false, authenticated: false, username: null, error: nativeMessage('github.auth.cancelled') };
    }
    if (!success) {
      const failure = githubService.getLastAuthenticationFailure?.();
      if (failure?.invalidCredentials) {
        clearSavedGithubTokenSecurely();
        githubService.logout();
        await clearGithubCatalogCache();
      }
      return {
        success: false,
        authenticated: githubService.isAuthenticated(),
        username: githubService.getUsername(),
        error: failure?.message,
        authenticationRequired: failure?.invalidCredentials === true,
      };
    }
    const persist = persistGithubToken(savedToken.token, normalizedHost);
    readGithubCatalogCache(normalizedHost, githubService.getUsername());

    return {
      success: true,
      authenticated: true,
      username: githubService.getUsername(),
      tokenPersisted: persist.tokenPersisted,
      error: persist.persistWarning,
    };
  });

  handleNativeRequest(IpcChannel.GithubDeviceStart, async () => {
    const generation = beginAuthAttempt();
    const startingServiceGeneration = serviceGeneration();
    try {
      const settings = readSettingsWithMigration();
      const flow = await githubService.startDeviceFlow(settings.githubOauthClientId, settings.githubHost);
      if (!isCurrentAuthAttempt(generation) || serviceGeneration() !== startingServiceGeneration) return staleAuthError();
      return { success: true, data: flow };
    } catch (error: unknown) {
      const message = toErrorMessage(error, nativeMessage('github.auth.startFailed'));
      return { success: false, error: message };
    }
  });

  handleNativeRequest(IpcChannel.GithubDevicePoll, async (_event: IpcMainInvokeEvent, deviceCode: string) => {
    const generation = beginAuthAttempt();
    const startingServiceGeneration = serviceGeneration();
    try {
      const normalizedDeviceCode = (deviceCode || '').trim();
      if (!normalizedDeviceCode) {
        return { success: false, error: nativeMessage('github.auth.codeMissing') };
      }

      const settings = readSettingsWithMigration();
      const normalizedHost = githubService.normalizeHost(settings.githubHost);
      const result = await githubService.pollDeviceFlow(normalizedDeviceCode, settings.githubOauthClientId, normalizedHost);
      if (!isCurrentAuthAttempt(generation) || serviceGeneration() !== startingServiceGeneration) return staleAuthError();
      if (result.status === 'pending') {
        return { success: true, data: { status: 'pending', interval: result.interval || null } };
      }

      if (result.status === 'error') {
        return {
          success: true,
          data: {
            status: 'error',
            error: result.error,
            errorDescription: result.errorDescription || null,
          },
        };
      }

      const authenticated = await githubService.authenticate(result.accessToken, normalizedHost, () => isCurrentAuthAttempt(generation));
      if (!isCurrentAuthAttempt(generation)) return staleAuthError();
      if (!authenticated) {
        return { success: false, error: lastAuthenticationError() || nativeMessage('github.auth.deviceFailed') };
      }

      const persist = persistGithubToken(result.accessToken, normalizedHost);
      readGithubCatalogCache(normalizedHost, githubService.getUsername());
      return {
        success: true,
        data: {
          status: 'success',
          username: githubService.getUsername(),
          tokenPersisted: persist.tokenPersisted,
        },
        error: persist.persistWarning,
      };
    } catch (error: unknown) {
      const message = toErrorMessage(error, nativeMessage('github.auth.pollFailed'));
      return { success: false, error: message };
    }
  });

  handleNativeRequest(IpcChannel.GithubWebLogin, async () => {
    const generation = beginAuthAttempt();
    const startingServiceGeneration = serviceGeneration();
    abortGithubCliLogin();
    const abortController = new AbortController();
    activeGithubCliLogin = abortController;
    try {
      const settings = readSettingsWithMigration();
      const normalizedHost = githubService.normalizeHost(settings.githubHost);
      const tokenResult = await runGithubCliOneClickLogin(normalizedHost, abortController.signal);
      if (!isCurrentAuthAttempt(generation) || serviceGeneration() !== startingServiceGeneration) return staleAuthError();

      const authenticated = await githubService.authenticate(tokenResult.accessToken, normalizedHost, () => isCurrentAuthAttempt(generation));
      if (!isCurrentAuthAttempt(generation)) return staleAuthError();
      if (!authenticated) {
        return { success: false, error: lastAuthenticationError() || nativeMessage('github.auth.cliTokenFailed') };
      }

      const persist = persistGithubToken(tokenResult.accessToken, normalizedHost);
      readGithubCatalogCache(normalizedHost, githubService.getUsername());
      return {
        success: true,
        data: {
          username: githubService.getUsername(),
          tokenPersisted: persist.tokenPersisted,
        },
        error: persist.persistWarning,
      };
    } catch (error: unknown) {
      if (abortController.signal.aborted || !isCurrentAuthAttempt(generation) || serviceGeneration() !== startingServiceGeneration) {
        return staleAuthError();
      }
      const message = toErrorMessage(error, nativeMessage('github.auth.cliLoginFailed'));
      return { success: false, error: message };
    } finally {
      if (activeGithubCliLogin === abortController) {
        activeGithubCliLogin = null;
      }
    }
  });

  handleNativeRequest(IpcChannel.GithubLogout, async () => {
    authGeneration += 1;
    abortGithubCliLogin();
    let persistenceError: string | null = null;
    try {
      clearSavedGithubTokenSecurely();
    } catch (error: unknown) {
      persistenceError = toErrorMessage(error, nativeMessage('github.auth.deleteFailed'));
    }
    githubService.logout();
    await clearGithubCatalogCache();
    if (persistenceError) {
      return { success: false, error: persistenceError, sessionCleared: true } as const;
    }
    return { success: true } as const;
  });

  handleNativeRequest(IpcChannel.GithubCheckAuthStatus, async () => {
    return {
      authenticated: githubService.isAuthenticated(),
      username: githubService.getUsername(),
    };
  });
}
