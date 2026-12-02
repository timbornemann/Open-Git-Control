import { Button } from '@/components/ui/Button';
import { ActionRequirement } from '@/components/ui/ActionRequirement';
import { openSystemTools, useSystemTools } from '@/app/state/systemToolsStore';
import { useI18n } from '@/i18n';
import type { BrowserRequirement } from './hostingConnectionRequirements';

export function HostingAuthenticationActions({
  busy,
  token,
  method,
  requirement,
  configure,
  save,
  signInWithCli,
}: {
  busy: boolean;
  token: boolean;
  method: 'token' | 'browser';
  requirement: BrowserRequirement | null;
  configure: () => void;
  save: () => void;
  signInWithCli?: () => void;
}) {
  const { t } = useI18n();
  const cliState = useSystemTools((state) => state.status?.tools.find((tool) => tool.id === 'github-cli')?.state);
  const cliUnavailable = cliState === 'missing' || cliState === 'unusable';
  return (
    <div className="hosting-actions">
      {method === 'token' ? (
        <Button type="submit" variant="primary" disabled={busy || !token}>
          {t('ui.hostingAuthenticationActions.signInWithToken')}
        </Button>
      ) : (
        <ActionRequirement
          reason={!busy ? requirement?.reason : null}
          remedy={{ label: t('ui.hostingAuthenticationActions.configureOauth'), onClick: configure }}
        >
          <Button type="submit" variant="primary" disabled={busy || Boolean(requirement)}>
            {t('ui.hostingAuthenticationActions.signInInBrowser')}
          </Button>
        </ActionRequirement>
      )}
      <Button type="button" disabled={busy} onClick={save}>
        {t('ui.hostingAuthenticationActions.saveWithoutSigningIn')}
      </Button>
      {method === 'browser' && signInWithCli && (
        <ActionRequirement
          reason={!busy && cliUnavailable ? t('ui.hostingAuthenticationActions.gitHubCliIsUnavailable') : null}
          remedy={{ label: t('ui.hostingAuthenticationActions.openTools'), onClick: () => openSystemTools('github-cli') }}
        >
          <Button type="button" disabled={busy || cliUnavailable} onClick={signInWithCli}>
            GitHub CLI
          </Button>
        </ActionRequirement>
      )}
    </div>
  );
}
