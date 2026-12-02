import { useId, useState } from 'react';
import { DialogContext } from '@/components/DialogSections';
import { TextField } from '@/components/ui/TextField';
import { hostingClient } from '@/services/hostingClient';
import { useI18n } from '@/i18n';
import type { HostedRepository, HostingCapabilities } from '@/types/hostingDtos';
import { hostedRepositoryKey, useHostingState } from './hostingState';
import { useHostingTask } from './useHostingTask';
import { HostingDialog } from './HostingDialog';

export function HostingForkDialog({
  repository,
  capabilities,
  open,
  onClose,
}: {
  repository: HostedRepository;
  capabilities: HostingCapabilities;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const formId = useId();
  const [namespace, setNamespace] = useState('');
  const [name, setName] = useState('');
  const [defaultBranchOnly, setDefaultBranchOnly] = useState(false);
  const task = useHostingTask(hostedRepositoryKey(repository));
  const state = useHostingState();
  return (
    <HostingDialog
      open={open}
      title={t('ui.hostingForkDialog.forkRepository')}
      onClose={() => {
        if (!task.busy) onClose();
      }}
      cancelDisabled={task.busy}
      confirmForm={formId}
      confirmLabel={t('ui.hostingForkDialog.createFork')}
      confirmDisabled={task.busy}
    >
      <DialogContext items={[{ label: t('ui.common.repository'), value: repository.fullName }]} />
      <form
        id={formId}
        className="hosting-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!task.busy)
            void task.run(
              () =>
                hostingClient.request('fork', { repository: repository.ref, namespace: namespace || undefined, name: name || undefined, defaultBranchOnly }),
              (fork) => {
                state.refresh();
                state.select(fork);
                onClose();
              },
            );
        }}
      >
        <label>
          {t('ui.hostingForkDialog.destinationNamespace')}
          <TextField value={namespace} onChange={(event) => setNamespace(event.target.value)} />
        </label>
        <label>
          {t('ui.hostingForkDialog.optionalName')}
          <TextField value={name} onChange={(event) => setName(event.target.value)} placeholder={repository.name} />
        </label>
        {capabilities.defaultBranchOnlyFork && (
          <label className="hosting-checkbox">
            <input type="checkbox" checked={defaultBranchOnly} onChange={(event) => setDefaultBranchOnly(event.target.checked)} />
            {t('ui.hostingForkDialog.defaultBranchOnly')}
          </label>
        )}
        {task.error && (
          <p className="hosting-error" role="alert">
            {task.error}
          </p>
        )}
      </form>
    </HostingDialog>
  );
}
