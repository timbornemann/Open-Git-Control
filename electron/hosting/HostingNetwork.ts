import { nativeMessage } from '../main-process/nativeMessage';
import { net } from 'electron';
import { hostingManualFetch } from './HostingChromiumRequest';

export class HostingNetworkError extends Error {
  readonly status = 0;
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'HostingNetworkError';
  }
}

/** Only recognized codes leave the process; raw fetch errors can contain credentials or OAuth codes. */
function networkCodes(reason: unknown): Set<string> {
  const pending: unknown[] = [reason];
  const seen = new Set<unknown>();
  const codes = new Set<string>();
  while (pending.length && seen.size < 16) {
    const value = pending.shift();
    if (!value || typeof value !== 'object' || seen.has(value)) continue;
    seen.add(value);
    const error = value as { code?: unknown; message?: unknown; name?: unknown; cause?: unknown; errors?: unknown[] };
    for (const text of [error.code, error.message, error.name])
      if (typeof text === 'string')
        for (const code of text
          .slice(0, 8192)
          .toUpperCase()
          .match(/\b[A-Z][A-Z_\d]{2,}\b/g) || [])
          codes.add(code);
    pending.push(error.cause);
    if (Array.isArray(error.errors)) pending.push(...error.errors.slice(0, 16));
  }
  return codes;
}

export function hostingNetworkError(reason: unknown, url: URL, signal?: AbortSignal | null): HostingNetworkError {
  const codes = networkCodes(reason);
  const has = (...expected: string[]) => expected.some((code) => codes.has(code));
  const server = url.origin;
  if (signal?.aborted || has('ABORTERROR', 'ERR_ABORTED', 'TIMEOUTERROR')) {
    const timedOut = signal?.reason?.name === 'TimeoutError' || has('TIMEOUTERROR');
    return new HostingNetworkError(
      timedOut ? 'request_timeout' : 'request_cancelled',
      timedOut ? nativeMessage('backend.hostingNetwork.requestServerTimedOut', { server }) : nativeMessage('backend.hostingNetwork.hostingRequestCancelled'),
    );
  }
  if (
    has(
      'ERR_CERT_AUTHORITY_INVALID',
      'DEPTH_ZERO_SELF_SIGNED_CERT',
      'SELF_SIGNED_CERT_IN_CHAIN',
      'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
      'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
      'CERT_UNTRUSTED',
    )
  )
    return new HostingNetworkError('certificate_untrusted', nativeMessage('backend.hostingNetwork.tlsCertificateServerNotTrustedLocalCaddyServer', { server }));
  if (has('ERR_CERT_DATE_INVALID', 'CERT_HAS_EXPIRED', 'CERT_NOT_YET_VALID'))
    return new HostingNetworkError('certificate_date_invalid', nativeMessage('backend.hostingNetwork.tlsCertificateServerHasExpiredNotYetValid', { server }));
  if (has('ERR_CERT_COMMON_NAME_INVALID', 'ERR_TLS_CERT_ALTNAME_INVALID'))
    return new HostingNetworkError(
      'certificate_hostname_mismatch',
      nativeMessage('backend.hostingNetwork.tlsCertificateDoesNotMatchServerUseHostname', { server }),
    );
  if (has('ERR_CERT_REVOKED'))
    return new HostingNetworkError(
      'certificate_revoked',
      nativeMessage('backend.hostingNetwork.tlsCertificateServerRevokedReplaceServerCertificate', { server }),
    );
  if (has('ERR_NAME_NOT_RESOLVED', 'ENOTFOUND', 'EAI_AGAIN'))
    return new HostingNetworkError('dns_failed', nativeMessage('backend.hostingNetwork.serverNameServerCouldNotResolvedCheckServer', { server }));
  if (has('ERR_PROXY_CONNECTION_FAILED', 'ERR_TUNNEL_CONNECTION_FAILED', 'ERR_NO_SUPPORTED_PROXIES'))
    return new HostingNetworkError('proxy_failed', nativeMessage('backend.hostingNetwork.proxyConnectionServerFailedCheckSystemProxyAnd', { server }));
  if (has('ERR_CONNECTION_REFUSED', 'ECONNREFUSED'))
    return new HostingNetworkError(
      'connection_refused',
      nativeMessage('backend.hostingNetwork.connectionServerRefusedCheckThatForgejoReverseProxy', { server }),
    );
  if (has('ERR_CONNECTION_TIMED_OUT', 'ERR_TIMED_OUT', 'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT'))
    return new HostingNetworkError('request_timeout', nativeMessage('backend.hostingNetwork.connectionServerTimedOutCheckServerFirewallAnd', { server }));
  if (has('ERR_ADDRESS_UNREACHABLE', 'ERR_INTERNET_DISCONNECTED', 'ENETUNREACH', 'EHOSTUNREACH'))
    return new HostingNetworkError('server_unreachable', nativeMessage('backend.hostingNetwork.serverServerUnreachableCheckLocalNetworkVPNAnd', { server }));
  if ([...codes].some((code) => code.startsWith('ERR_CERT_') || code.startsWith('ERR_SSL_') || code.startsWith('ERR_TLS_')))
    return new HostingNetworkError('tls_failed', nativeMessage('backend.hostingNetwork.secureConnectionServerFailedCheckServerCertificateChain', { server }));
  return new HostingNetworkError('network_failed', nativeMessage('backend.hostingNetwork.couldNotConnectServerCheckServerURLCertificate', { server }));
}

/** Chromium uses the device's certificate trust and proxy configuration. TLS verification remains enabled. */
export const hostingFetch: typeof fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)
    throw new HostingNetworkError('invalid_url', nativeMessage('backend.hostingNetwork.invalidHostingURL'));
  try {
    if (init?.redirect === 'manual') return await hostingManualFetch(new Request(input, { ...init, credentials: 'omit', cache: 'no-store' }));
    return await net.fetch(input instanceof URL ? input.href : input, {
      ...init,
      credentials: 'omit',
      cache: 'no-store',
      bypassCustomProtocolHandlers: true,
    });
  } catch (reason) {
    throw hostingNetworkError(reason, url, init?.signal);
  }
};
