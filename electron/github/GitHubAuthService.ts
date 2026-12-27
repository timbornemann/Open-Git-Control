import { GITHUB_SIGN_IN_SCOPES } from '../../src/shared/githubScopes';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { nativeMessage } from '../main-process/nativeMessage';
import {
  ACCESS_TOKEN_PATH,
  DEFAULT_HOST,
  DEVICE_CODE_PATH,
  type DeviceFlowPollResult,
  type DeviceFlowStartResult,
  type GitHubAuthSession,
  type GitHubOctokit,
  type WebFlowExchangeParams,
  type WebFlowExchangeResult,
  oauthEndpointForHost,
} from './types';
import { getGithubErrorStatus, getGithubRawErrorMessage, getGithubUserFacingErrorMessage } from './githubErrorUtils';

type OctokitConstructor = new (options: { auth: string; baseUrl: string }) => GitHubOctokit;

const GITHUB_REQUEST_TIMEOUT_MS = 20_000;

export type GitHubAuthenticationFailure = {
  message: string;
  invalidCredentials: boolean;
};

const isInvalidCredentialError = (error: unknown): boolean => {
  const status = getGithubErrorStatus(error);
  return status === 401 || /bad credentials|invalid (access )?token/i.test(getGithubRawErrorMessage(error));
};

export class GitHubAuthService {
  private lastAuthenticationFailure: GitHubAuthenticationFailure | null = null;

  private normalizeClientId(value: unknown): string | null {
    if (typeof value !== 'string') {
      return null;
    }
    const normalized = value.trim();
    return normalized || null;
  }

  normalizeHost(value: unknown): string {
    if (typeof value !== 'string') {
      return DEFAULT_HOST;
    }
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) {
      return DEFAULT_HOST;
    }

    const withoutProtocol = trimmed.replace(/^https?:\/\//, '').replace(/\/+$/, '');
    if (!withoutProtocol || /[^a-z0-9.\-:]/.test(withoutProtocol)) {
      return DEFAULT_HOST;
    }

    return withoutProtocol;
  }

  getApiBaseUrl(configuredHost?: string | null): string {
    const host = this.normalizeHost(configuredHost);
    if (host === DEFAULT_HOST) {
      return 'https://api.github.com';
    }
    return `https://${host}/api/v3`;
  }

  private getOauthHost(configuredHost?: string | null): string {
    return this.normalizeHost(configuredHost);
  }

  private getOauthClientId(configuredClientId?: string | null): string | null {
    const settingsClientId = this.normalizeClientId(configuredClientId);
    if (settingsClientId) {
      return settingsClientId;
    }

    const envClientId = this.normalizeClientId(process.env.GITHUB_OAUTH_CLIENT_ID);
    return envClientId;
  }

  isDeviceFlowConfigured(configuredClientId?: string | null): boolean {
    return Boolean(this.getOauthClientId(configuredClientId));
  }

  getLastAuthenticationFailure(): GitHubAuthenticationFailure | null {
    return this.lastAuthenticationFailure;
  }

  private async runWithTimeout<T>(request: (signal: AbortSignal) => Promise<T>, operation: string, parentSignal?: AbortSignal): Promise<T> {
    if (parentSignal?.aborted) {
      throw new Error(nativeMessage('github.auth.operationCancelled', { operation }));
    }

    const controller = new AbortController();
    let timedOut = false;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
        reject(new NativeMessageError('backend.gitHubAuth.operationTimedOut', { operation }));
      }, GITHUB_REQUEST_TIMEOUT_MS);
    });
    const abortFromParent = () => controller.abort();
    parentSignal?.addEventListener('abort', abortFromParent, { once: true });

    try {
      return await Promise.race([request(controller.signal), timeoutPromise]);
    } catch (error) {
      if (timedOut) {
        throw new Error(nativeMessage('github.auth.operationTimeout', { operation, seconds: Math.floor(GITHUB_REQUEST_TIMEOUT_MS / 1000) }));
      }
      throw error;
    } finally {
      if (timeout !== null) clearTimeout(timeout);
      parentSignal?.removeEventListener('abort', abortFromParent);
    }
  }

  private authenticationFailed(error: unknown): null {
    this.lastAuthenticationFailure = {
      message: getGithubUserFacingErrorMessage(error, nativeMessage('github.auth.failed')),
      invalidCredentials: isInvalidCredentialError(error),
    };
    return null;
  }

  async authenticate(token: string, configuredHost?: string | null, signal?: AbortSignal): Promise<GitHubAuthSession | null> {
    this.lastAuthenticationFailure = null;
    try {
      const host = this.normalizeHost(configuredHost);

      // Using new Function prevents TypeScript from compiling dynamic import into require().
      const _importDynamic = new Function('modulePath', 'return import(modulePath)');
      const { Octokit } = (await _importDynamic('octokit')) as { Octokit: OctokitConstructor };
      const octokit = new Octokit({ auth: token, baseUrl: this.getApiBaseUrl(host) });

      await this.runWithTimeout(
        (requestSignal) => octokit.rest.rateLimit.get({ request: { signal: requestSignal } } as any),
        nativeMessage('output.gitHubAuth.githubTokenValidation'),
        signal,
      );

      let username: string | null = null;
      try {
        const { data } = await this.runWithTimeout<{ data?: { login?: string | null } }>(
          (requestSignal) => octokit.rest.users.getAuthenticated({ request: { signal: requestSignal } } as any) as any,
          nativeMessage('output.gitHubAuth.githubUserLookup'),
          signal,
        );
        username = data?.login || null;
        console.log('GitHub Authenticated as:', username, 'on host:', host);
      } catch (error) {
        if (getGithubErrorStatus(error) !== 403) return this.authenticationFailed(error);
        console.log('GitHub Authenticated (user lookup is not permitted for this token). Host:', host);
      }

      return {
        octokit,
        token,
        username,
        host,
      };
    } catch (e) {
      console.error('GitHub Auth Error:', (e as Error).message);
      return this.authenticationFailed(e);
    }
  }

  async startDeviceFlow(configuredClientId?: string | null, configuredHost?: string | null): Promise<DeviceFlowStartResult> {
    const host = this.getOauthHost(configuredHost);

    const clientId = this.getOauthClientId(configuredClientId);
    if (!clientId) {
      throw new Error(nativeMessage('github.auth.deviceNotConfigured'));
    }

    const params = new URLSearchParams();
    params.set('client_id', clientId);
    params.set('scope', GITHUB_SIGN_IN_SCOPES.join(' '));

    const response = await this.runWithTimeout(
      (signal) =>
        fetch(oauthEndpointForHost(host, DEVICE_CODE_PATH), {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
          signal,
        }),
      nativeMessage('output.gitHubAuth.githubDeviceFlowRequest'),
    );

    if (!response.ok) {
      throw new Error(nativeMessage('github.auth.startStatus', { status: response.status }));
    }

    const payload = (await response.json()) as {
      device_code?: string;
      user_code?: string;
      verification_uri?: string;
      expires_in?: number;
      interval?: number;
      error?: string;
      error_description?: string;
    };

    if (payload.error) {
      throw new Error(payload.error_description || payload.error);
    }

    if (!payload.device_code || !payload.user_code || !payload.verification_uri) {
      throw new Error(nativeMessage('github.auth.incompleteDeviceResponse'));
    }

    return {
      deviceCode: payload.device_code,
      userCode: payload.user_code,
      verificationUri: payload.verification_uri,
      expiresIn: Number(payload.expires_in || 900),
      interval: Number(payload.interval || 5),
    };
  }

  async pollDeviceFlow(deviceCode: string, configuredClientId?: string | null, configuredHost?: string | null): Promise<DeviceFlowPollResult> {
    const host = this.getOauthHost(configuredHost);

    const clientId = this.getOauthClientId(configuredClientId);
    if (!clientId) {
      return {
        status: 'error',
        error: 'oauth_not_configured',
        errorDescription: nativeMessage('github.auth.missingClientId'),
      };
    }

    const params = new URLSearchParams();
    params.set('client_id', clientId);
    params.set('device_code', deviceCode);
    params.set('grant_type', 'urn:ietf:params:oauth:grant-type:device_code');

    const response = await this.runWithTimeout(
      (signal) =>
        fetch(oauthEndpointForHost(host, ACCESS_TOKEN_PATH), {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
          signal,
        }),
      nativeMessage('output.gitHubAuth.githubDeviceFlowTokenRequest'),
    );

    if (!response.ok) {
      return {
        status: 'error',
        error: 'request_failed',
        errorDescription: nativeMessage('github.auth.tokenStatus', { status: response.status }),
      };
    }

    const payload = (await response.json()) as {
      access_token?: string;
      token_type?: string;
      scope?: string;
      error?: string;
      error_description?: string;
      interval?: number;
    };

    if (payload.error) {
      if (payload.error === 'authorization_pending') {
        return { status: 'pending' };
      }
      if (payload.error === 'slow_down') {
        return { status: 'pending', interval: Number(payload.interval || 10) };
      }
      return {
        status: 'error',
        error: payload.error,
        errorDescription: payload.error_description,
      };
    }

    if (!payload.access_token) {
      return {
        status: 'error',
        error: 'missing_access_token',
        errorDescription: nativeMessage('github.auth.missingToken'),
      };
    }

    return {
      status: 'success',
      accessToken: payload.access_token,
      tokenType: payload.token_type || 'bearer',
      scope: payload.scope || '',
    };
  }

  async exchangeWebFlowCode(params: WebFlowExchangeParams): Promise<WebFlowExchangeResult> {
    const host = this.getOauthHost(params.configuredHost);

    const clientId = this.getOauthClientId(params.configuredClientId);
    if (!clientId) {
      throw new Error(nativeMessage('github.auth.browserNotConfigured'));
    }

    const body = new URLSearchParams();
    body.set('client_id', clientId);
    body.set('code', params.code);
    body.set('redirect_uri', params.redirectUri);
    body.set('code_verifier', params.codeVerifier);

    const envClientSecret = this.normalizeClientId(process.env.GITHUB_OAUTH_CLIENT_SECRET);
    if (envClientSecret) {
      body.set('client_secret', envClientSecret);
    }

    const response = await this.runWithTimeout(
      (signal) =>
        fetch(oauthEndpointForHost(host, ACCESS_TOKEN_PATH), {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: body.toString(),
          signal,
        }),
      nativeMessage('output.gitHubAuth.githubOAuthTokenExchange'),
    );

    if (!response.ok) {
      throw new Error(nativeMessage('github.auth.exchangeFailed', { status: response.status }));
    }

    const payload = (await response.json()) as {
      access_token?: string;
      token_type?: string;
      scope?: string;
      error?: string;
      error_description?: string;
    };

    if (payload.error) {
      throw new Error(payload.error_description || payload.error);
    }

    if (!payload.access_token) {
      throw new Error(nativeMessage('github.auth.missingOauthToken'));
    }

    return {
      accessToken: payload.access_token,
      tokenType: payload.token_type || 'bearer',
      scope: payload.scope || '',
    };
  }
}
