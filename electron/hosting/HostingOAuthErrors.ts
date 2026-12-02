import { nativeMessage } from '../main-process/nativeMessage';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import type { HostingConnection } from '../../src/types/hostingDtos';

const MAX_ERROR_BYTES = 8192;
type OAuthFailure = { error?: unknown; error_description?: unknown };
const knownCodes = new Set([
  'invalid_client',
  'unauthorized_client',
  'invalid_grant',
  'invalid_request',
  'unsupported_grant_type',
  'invalid_scope',
  'access_denied',
  'server_error',
  'temporarily_unavailable',
]);

async function readFailure(response: Response): Promise<OAuthFailure> {
  const reader = response.body?.getReader();
  if (!reader) return {};
  try {
    let size = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_ERROR_BYTES) return {};
      chunks.push(value);
    }
    const payload: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return payload && typeof payload === 'object' ? payload : {};
  } catch {
    return {};
  } finally {
    void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

/** Only recognized protocol errors become diagnostics; response text may contain credentials. */
export async function oauthExchangeError(connection: HostingConnection, response: Response): Promise<Error> {
  const payload = await readFailure(response);
  const code = typeof payload.error === 'string' && knownCodes.has(payload.error) ? payload.error : undefined;
  const description = typeof payload.error_description === 'string' ? payload.error_description.trim().toLowerCase() : '';
  let reason = nativeMessage('backend.hostingOAuthErrors.checkOAuthApplicationRegistrationAndExactCallbackURL');
  if (['unexpected redirect uri', 'redirect_uri mismatch', 'redirect uri mismatch'].includes(description)) {
    reason = nativeMessage('backend.hostingOAuthErrors.callbackURLDoesNotMatchUseExactSame');
  } else if (description === 'failed pkce code challenge') {
    reason = nativeMessage('backend.hostingOAuthErrors.serverRejectedPKCEVerificationStartNewBrowserSign');
  } else if (code === 'invalid_client' || ['invalid empty client secret', 'invalid client secret'].includes(description)) {
    reason = nativeMessage('backend.hostingOAuthErrors.serverRejectedOAuthClientIDClientSecret');
    if (connection.provider === 'forgejo') reason += nativeMessage('backend.hostingOAuthErrors.confidentialForgejoApplicationRequiresClientSecretInBrowser');
    else reason += nativeMessage('backend.hostingOAuthErrors.checkCredentialsRegisteredOAuthApplication');
  } else if (code === 'invalid_grant' || code === 'unauthorized_client') {
    reason = nativeMessage('backend.hostingOAuthErrors.authorizationCodeRejectedExpiredStartNewBrowserSign');
  } else if (code === 'access_denied') {
    reason = nativeMessage('backend.hostingOAuthErrors.serverDeniedAccessOAuthApplication');
  } else if (code === 'server_error' || code === 'temporarily_unavailable' || response.status >= 500) {
    reason = nativeMessage('backend.hostingOAuthErrors.oauthServerCurrentlyUnavailableTrySigningInAgain');
  }
  return new NativeMessageError('backend.hostingOAuthErrors.oauthSignInFailedStatusValueReason', {
    status: response.status,
    value: code ? `, ${code}` : '',
    reason,
  });
}
