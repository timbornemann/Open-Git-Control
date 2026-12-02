import { nativeMessage } from '../main-process/nativeMessage';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
const REMOTE_PROTOCOLS = new Set(['http', 'https', 'ssh', 'git', 'file', 'ftp', 'ftps', 'git+ssh', 'ssh+git']);

/** Match Git's URL grammar, which also accepts digit-prefixed and empty helper names. */
export function assertSafeGitRemoteTransport(
  value: string,
  helperMessage = nativeMessage('output.gitRemoteTransportSafety.gitRemoteHelperURLsNotAllowed'),
): void {
  if (/^(?:[a-z0-9][a-z0-9+.-]*)?::/i.test(value)) throw new Error(helperMessage);
  const scheme = /^([a-z0-9][a-z0-9+.-]*):\/\//i.exec(value)?.[1].toLowerCase();
  if (scheme && !REMOTE_PROTOCOLS.has(scheme)) throw new NativeMessageError('backend.gitRemoteTransportSafety.unsupportedGitRemoteTransport');
}
