import { NativeMessageError } from '../../src/shared/nativeTranslation';
const unsafeCharacters = (value: string): boolean =>
  /\s/.test(value) || [...value].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127);

/** A force refspec must never turn a lease-protected push into an unconditional one. */
export function safePushRefspec(value: string, allowForce = false): string {
  if (!value || unsafeCharacters(value)) throw new NativeMessageError('backend.gitRefspecSafety.invalidPushRefspec');
  if (value.startsWith('+') && !allowForce) throw new NativeMessageError('backend.gitRefspecSafety.forceRefspecsRequireForceLease');
  const refspec = value.startsWith('+') ? value.slice(1) : value;
  const [source, destination, extra] = refspec.split(':');
  if (!source) throw new NativeMessageError('backend.gitRefspecSafety.deletionAndMatchingPushRefspecsNotAllowedThrough');
  if (source.startsWith('-') || source.startsWith('+') || source.startsWith('^') || destination === '' || destination?.startsWith('-') || extra !== undefined)
    throw new NativeMessageError('backend.gitRefspecSafety.invalidPushRefspec');
  return refspec;
}

export function assertSafeFetchRefspec(value: string): void {
  if (value.startsWith('+')) throw new NativeMessageError('backend.gitRefspecSafety.forceRefspecsNotAllowedGitFetch');
  if (!value || value.startsWith('-') || unsafeCharacters(value)) throw new NativeMessageError('backend.gitRefspecSafety.invalidFetchRefspec');
}

export const isPushLease = (arg: string): boolean => arg === '--force-with-lease' || arg.startsWith('--force-with-lease=');
