import type { CatalogTranslateFn } from '@/i18n';
import type { HostingProvider } from '@/types/hostingDtos';

export type BrowserRequirement = { reason: string; field: 'clientId' | 'server' | 'callback' | 'loopback' };
export function browserSignInRequirement(
  values: { provider: HostingProvider; clientId: string; serverUrl: string; redirectUri: string; allowHttpLoopback: boolean },
  t: CatalogTranslateFn,
): BrowserRequirement | null {
  if (!values.clientId.trim())
    return {
      reason: t('ui.hostingConnectionRequirements.browserSignInRequiresAnOauthClient'),
      field: 'clientId',
    };
  if (!values.serverUrl.trim()) return { reason: t('ui.hostingConnectionRequirements.signInRequiresAServerUrl'), field: 'server' };
  if (values.provider !== 'github' && !values.redirectUri.trim())
    return {
      reason: t('ui.hostingConnectionRequirements.browserSignInRequiresTheRegisteredCallback'),
      field: 'callback',
    };
  if (values.provider === 'bitbucket-data-center' && !values.allowHttpLoopback)
    return {
      reason: t('ui.hostingConnectionRequirements.theAdministratorMustPermitTheHttpLoopback'),
      field: 'loopback',
    };
  return null;
}
