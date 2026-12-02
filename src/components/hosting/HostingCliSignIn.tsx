import { Button } from '@/components/ui/Button';
import { ActionRequirement } from '@/components/ui/ActionRequirement';
import { openSystemTools, useSystemTools } from '@/app/state/systemToolsStore';
import { useI18n } from '@/i18n';

export function HostingCliSignIn({ busy, signIn }: { busy: boolean; signIn: () => void }) {
  const { t } = useI18n();
  const cliState = useSystemTools((state) => state.status?.tools.find((tool) => tool.id === 'github-cli')?.state);
  const cliUnavailable = cliState === 'missing' || cliState === 'unusable';
  return (
    <ActionRequirement
      reason={!busy && cliUnavailable ? t('ui.hostingAuthenticationActions.gitHubCliIsUnavailable') : null}
      remedy={{ label: t('ui.hostingAuthenticationActions.openTools'), onClick: () => openSystemTools('github-cli') }}
    >
      <Button variant="ghost" disabled={busy || cliUnavailable} onClick={signIn}>
        GitHub CLI
      </Button>
    </ActionRequirement>
  );
}
