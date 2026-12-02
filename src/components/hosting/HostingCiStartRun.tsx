import { useId, useRef, useState } from 'react';
import { ChevronRight, Loader2, Play, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useI18n } from '@/i18n';
import { hostingClient } from '@/services/hostingClient';
import type { HostedRepository } from '@/types/hostingDtos';
import { hostedRepositoryKey } from './hostingState';
import { useHostingTask } from './useHostingTask';
import { HostingCiWorkflowField } from './HostingCiWorkflowField';

export function HostingCiStartRun({
  id,
  repository,
  defaultRef,
  repoPath,
  onClose,
  onStarted,
}: {
  id: string;
  repository: HostedRepository;
  defaultRef: string;
  repoPath?: string | null;
  onClose: () => void;
  onStarted: () => void;
}) {
  const { t } = useI18n();
  const task = useHostingTask(hostedRepositoryKey(repository));
  const fieldsId = useId();
  const pending = useRef(false);
  const [workflow, setWorkflow] = useState('');
  const [ref, setRef] = useState(defaultRef);
  const [inputs, setInputs] = useState('{}');
  return (
    <section className="hosting-ci-start" id={id} aria-labelledby={`${fieldsId}-title`}>
      <header className="hosting-ci-start__heading">
        <Play size={14} aria-hidden="true" />
        <h3 id={`${fieldsId}-title`}>{t('ui.hostingCiStartRun.manualRun')}</h3>
        <span>{repository.fullName}</span>
      </header>
      <form
        className="hosting-ci-start__form"
        onSubmit={(event) => {
          event.preventDefault();
          if (pending.current) return;
          pending.current = true;
          void task
            .run(async () => {
              if (!ref.trim()) throw new Error(t('ui.hostingCiStartRun.enterABranchOrTag'));
              let parsed: unknown;
              try {
                parsed = inputs.trim() ? JSON.parse(inputs) : {};
              } catch {
                throw new Error(t('ui.hostingCiStartRun.inputsMustBeAValidJsonObject'));
              }
              if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object' || Object.values(parsed).some((value) => typeof value !== 'string'))
                throw new Error(t('ui.hostingCiStartRun.inputsMustBeAJsonObjectWith'));
              return hostingClient.request('dispatch', {
                repository: repository.ref,
                workflow: workflow.trim(),
                ref: ref.trim(),
                inputs: parsed as Record<string, string>,
              });
            }, onStarted)
            .finally(() => {
              pending.current = false;
            });
        }}
      >
        <div className="hosting-ci-start__fields">
          <HostingCiWorkflowField
            id={`${fieldsId}-workflow`}
            repository={repository}
            repoPath={repoPath}
            value={workflow}
            onChange={setWorkflow}
            disabled={task.busy}
          />
          <div className="hosting-ci-start__field">
            <label htmlFor={`${fieldsId}-ref`}>{t('ui.hostingCiStartRun.branchTag')}</label>
            <TextField
              id={`${fieldsId}-ref`}
              aria-describedby={`${fieldsId}-ref-help`}
              required
              value={ref}
              onChange={(event) => setRef(event.target.value)}
              disabled={task.busy}
            />
            <small id={`${fieldsId}-ref-help`}>{t('ui.hostingCiStartRun.branchOrTagForTheNewRun')}</small>
          </div>
        </div>
        <details className="hosting-ci-start__inputs">
          <summary>
            <ChevronRight size={13} className="hosting-ci-start__chevron" aria-hidden="true" />
            <SlidersHorizontal size={13} aria-hidden="true" />
            {t('ui.hostingCiStartRun.inputsOptional')}
          </summary>
          <label htmlFor={`${fieldsId}-inputs`}>
            {t('ui.hostingCiStartRun.inputsJson')}
            <TextField
              as="textarea"
              id={`${fieldsId}-inputs`}
              value={inputs}
              onChange={(event) => setInputs(event.target.value)}
              rows={4}
              spellCheck={false}
              disabled={task.busy}
            />
            <small>{t('ui.hostingCiStartRun.stringValuesAsJsonEGEnvironment')}</small>
          </label>
        </details>
        {task.error && (
          <p className="hosting-error" role="alert">
            {task.error}
          </p>
        )}
        <div className="hosting-ci-start__actions">
          <Button onClick={onClose} disabled={task.busy}>
            {t('ui.common.cancel')}
          </Button>
          <Button type="submit" variant="primary" icon={task.busy ? <Loader2 size={14} className="spin" /> : <Play size={14} />} disabled={task.busy}>
            {task.busy ? t('ui.hostingCiStartRun.starting') : t('ui.hostingCiStartRun.startRun')}
          </Button>
        </div>
      </form>
    </section>
  );
}
