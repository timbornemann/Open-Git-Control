import { useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useGitStore } from '@/contexts/AppStateContext';
import { localizeError } from '@/shared/utilityMessages';
import { useI18n } from '@/i18n';
import { hostingClient } from '@/services/hostingClient';
import type { HostedRepository, HostingLocalWorkflows } from '@/types/hostingDtos';
import { hostedRepositoryKey } from './hostingState';

export function HostingCiWorkflowField({
  id,
  repository,
  repoPath,
  value,
  onChange,
  disabled,
}: {
  id: string;
  repository: HostedRepository;
  repoPath?: string | null;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const { t } = useI18n();
  const onToast = useGitStore((state) => state.onToast);
  const [result, setResult] = useState<HostingLocalWorkflows | null>(null);
  const [loading, setLoading] = useState(Boolean(repoPath));
  const [revision, setRevision] = useState(0);
  const [manual, setManual] = useState(true);
  const edited = useRef(false);
  const callbacks = useRef({ onChange, onToast, t });
  callbacks.current = { onChange, onToast, t };
  const scope = JSON.stringify([hostedRepositoryKey(repository), repoPath]);
  useEffect(() => {
    let active = true;
    setResult(null);
    setLoading(Boolean(repoPath));
    if (repoPath) {
      void hostingClient
        .request('localWorkflows', { repository: repository.ref, repoPath })
        .then((next) => {
          if (!active) return;
          setResult(next);
          if (!edited.current && next.workflows.length) {
            setManual(false);
            callbacks.current.onChange(next.workflows[0].id);
          }
          if (next.issues.length)
            callbacks.current.onToast(
              callbacks.current.t('ui.hostingCiWorkflowField.someWorkflowFilesCouldNotBeRead', {
                paths: [...new Set(next.issues.map((issue) => issue.filePath))].join(', ').slice(0, 300),
              }),
              true,
            );
        })
        .catch((error: unknown) => {
          if (active)
            callbacks.current.onToast(
              callbacks.current.t('ui.hostingCiWorkflowField.localWorkflowsCouldNotBeLoaded', { error: localizeError(error, callbacks.current.t) }),
              true,
            );
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [scope, repoPath, repository.ref, revision]);
  const workflows = result?.workflows ?? [];
  const selected = !manual ? workflows.findIndex((entry) => entry.id === value) : -1;
  const manualEntry = selected < 0;
  return (
    <div className="hosting-ci-start__field">
      <label htmlFor={repoPath ? id : `${id}-manual`}>{t('ui.hostingCiWorkflowField.workflowPipeline')}</label>
      {repoPath && (
        <div className="hosting-ci-workflow__choice">
          <select
            id={id}
            className="ui-field ui-field--sm"
            aria-describedby={`${id}-help`}
            value={manualEntry ? 'manual' : String(selected)}
            disabled={disabled}
            onChange={(event) => {
              edited.current = true;
              const entry = workflows[Number(event.target.value)];
              setManual(event.target.value === 'manual');
              if (entry) onChange(entry.id);
            }}
          >
            {workflows.map((entry, index) => (
              <option key={`${entry.filePath}/${entry.id}`} value={index}>
                {entry.name} · {entry.filePath}
              </option>
            ))}
            <option value="manual">{t('ui.hostingCiWorkflowField.enterManually')}</option>
          </select>
          <Button
            variant="ghost"
            size="xs"
            icon={loading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
            aria-label={t('ui.hostingCiWorkflowField.refreshLocalWorkflows')}
            title={t('ui.hostingCiWorkflowField.refreshLocalWorkflows')}
            disabled={disabled || loading}
            onClick={() => setRevision((previous) => previous + 1)}
          />
        </div>
      )}
      {manualEntry && (
        <TextField
          id={`${id}-manual`}
          aria-label={t('ui.hostingCiWorkflowField.enterWorkflowManually')}
          aria-describedby={`${id}-help`}
          value={value}
          onChange={(event) => {
            edited.current = true;
            setManual(true);
            onChange(event.target.value);
          }}
          placeholder={result?.provider === 'gitlab' ? t('ui.hostingCiWorkflowField.emptyNewPipelineJobIdManualJob') : 'ci.yml'}
          disabled={disabled}
        />
      )}
      <small id={`${id}-help`}>
        {loading
          ? t('ui.hostingCiWorkflowField.readingLocalWorkflows')
          : workflows.length
            ? t('ui.hostingCiWorkflowField.localSuggestionsTheConfigurationMustAlsoExist')
            : repoPath
              ? result
                ? t('ui.hostingCiWorkflowField.noManuallyStartableLocalWorkflowsFoundEnter')
                : t('ui.hostingCiWorkflowField.localSuggestionsAreCurrentlyUnavailableEnterA')
              : t('ui.hostingCiWorkflowField.aLocalCloneProvidesWorkflowSuggestionsYou')}
      </small>
    </div>
  );
}
