import { AlertCircle, Check, RefreshCw } from 'lucide-react';
import { useI18n } from '@/i18n';
import { RUN_PROGRAM_LABELS, getRepositoryRunPrerequisiteIssues, type RepositoryRunPrerequisitesDto } from '@/shared/repositoryRunPrerequisites';
import type { RepositoryRunStepDto } from '@/types/repositoryRun';

export function RunPrerequisites({
  report,
  checking,
  failed,
  onRecheck,
}: {
  report?: RepositoryRunPrerequisitesDto;
  checking: boolean;
  failed: boolean;
  onRecheck: () => void;
}) {
  const { t } = useI18n();
  if (!checking && !failed && !report?.checks.length) return null;
  const checks = report?.checks.filter((check, index, entries) => entries.findIndex((entry) => entry.program === check.program) === index) ?? [];
  return (
    <section className="repository-run-prerequisites" aria-label={t('ui.runPrerequisites.requiredPrograms')} aria-busy={checking}>
      <div className="repository-run-prerequisites__header">
        <strong>{t('ui.runPrerequisites.requiredPrograms')}</strong>
        <button className="staging-tool-btn" onClick={onRecheck} disabled={checking}>
          <RefreshCw size={13} className={checking ? 'spin' : ''} />
          {checking ? t('ui.runPrerequisites.checking') : t('ui.runPrerequisites.checkAgain')}
        </button>
      </div>
      <p>{t('ui.runPrerequisites.forKnownTemplatesOnThisOperatingSystem')}</p>
      {failed ? (
        <p role="status">{t('ui.runPrerequisites.programsCouldNotBeCheckedPleaseCheck')}</p>
      ) : (
        <ul>
          {checks.map((check) => {
            const states = report!.checks.filter((entry) => entry.program === check.program);
            const state = states.some((entry) => entry.state === 'missing')
              ? 'missing'
              : states.some((entry) => entry.state === 'unknown')
                ? 'unknown'
                : 'available';
            return (
              <li key={check.program} data-state={state}>
                {state === 'available' ? <Check size={13} /> : <AlertCircle size={13} />}
                <span>{RUN_PROGRAM_LABELS[check.program]}</span>
                <small>
                  {state === 'available'
                    ? t('ui.runPrerequisites.available')
                    : state === 'missing'
                      ? t('ui.runPrerequisites.notFound')
                      : t('ui.runPrerequisites.notChecked')}
                </small>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function RunPrerequisiteHint({ steps, report }: { steps: Array<Omit<RepositoryRunStepDto, 'id'>>; report?: RepositoryRunPrerequisitesDto }) {
  const { t } = useI18n();
  const { missing, unknown } = getRepositoryRunPrerequisiteIssues(steps, report);
  const labels = (programs: typeof missing) => programs.map((program) => RUN_PROGRAM_LABELS[program]).join(', ');
  if (!missing.length && !unknown.length) return null;
  return (
    <span className="repository-run-prerequisite-hint" role="status">
      <AlertCircle size={12} />
      {missing.length
        ? t('ui.runPrerequisites.requiredLabelsNotFound', { labels: labels(missing) })
        : t('ui.runPrerequisites.stillToCheckLabels', { labels: labels(unknown) })}
    </span>
  );
}
