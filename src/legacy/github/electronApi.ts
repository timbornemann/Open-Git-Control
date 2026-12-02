import { createMessageError } from '@/i18nCore';
import { getElectronApi } from '@/services/electronApi';
import type { LegacyGithubAPI } from './contracts';

/** Only legacy test fixtures provide this namespace; production preload omits it. */
export const getLegacyGithubApi = (): LegacyGithubAPI | null => (getElectronApi() as unknown as { github?: LegacyGithubAPI } | null)?.github ?? null;
export const requireLegacyGithubApi = (): LegacyGithubAPI => {
  const api = getLegacyGithubApi();
  if (!api) throw createMessageError('rendererErrors.legacyGithubUnavailable');
  return api;
};
