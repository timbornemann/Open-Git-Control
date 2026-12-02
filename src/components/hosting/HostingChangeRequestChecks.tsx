import { hostingResultLabel } from './hostingLabels';
import { Button } from '@/components/ui/Button';
import { useState } from 'react';
import type { HostingChangeRequest, HostingStatus } from '@/types/hostingDtos';
import { hostingClient } from '@/services/hostingClient';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import { useI18n } from '@/i18n';
import { useHostingTask } from './useHostingTask';

export function HostingChangeRequestChecks({ change }: { change: HostingChangeRequest }) {
  const { t } = useI18n();
  const openExternalUrl = useOpenExternalUrl();
  const task = useHostingTask(`${change.source.connectionId}/${change.source.repositoryId}/${change.headSha}`);
  const [status, setStatus] = useState<HostingStatus | null>(null);
  return (
    <div>
      <Button
        disabled={task.busy}
        onClick={() => void task.run(() => hostingClient.request('status', { repository: change.source, ref: change.headSha }), setStatus)}
      >
        {t('ui.hostingChangeRequestChecks.checkCiAtTheChangeRequestRevision')}
      </Button>
      {status && (
        <>
          <p>{t('ui.hostingChangeRequestChecks.ciState', { state: hostingResultLabel(status.state, t) })}</p>
          {status.checks.map((check) => (
            <p key={check.id}>
              {t('ui.common.labelValue', { label: check.name, value: hostingResultLabel(check.status, t) })}{' '}
              {check.htmlUrl && <Button onClick={() => void openExternalUrl(check.htmlUrl!)}>{t('ui.common.open')}</Button>}
            </p>
          ))}
        </>
      )}
      {task.error && (
        <p className="hosting-error" role="alert">
          {task.error}
        </p>
      )}
    </div>
  );
}
