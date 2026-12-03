import React, { useEffect, useId, useMemo, useState } from 'react';
import { AlertCircle, Copy, FileWarning, Square, Terminal } from 'lucide-react';
import type { RepositoryRunStateDto } from '@/types/repositoryRun';
import { parseRepositoryRunOutput, type RepositoryRunProblem } from '@/utils/repositoryRunOutput';
import { cleanRepositoryRunLines } from '@/utils/repositoryRunMessages';
import { createRunConsoleEntries } from '@/utils/repositoryRunPresentation';
import { copyTextToClipboard } from '@/utils/clipboard';
import { useI18n } from '@/i18n';
import { useAppStateReader, useRepositoryContext, useRepositoryRunStore } from '@/contexts/AppStateContext';
import { requestRepositoryTodoDraft } from '@/components/project-planner/repositoryTodoDraftState';
import { buildRepositoryRunBugDraft } from '@/utils/repositoryRunBugDraft';
import { buildRepositoryRunBugInfo } from '@/utils/repositoryRunBugInfo';
import { RepositoryRunOutputPane } from './RepositoryRunOutputPane';
import { RepositoryRunProblemHint, RepositoryRunProblems } from './RepositoryRunProblems';
import { RepositoryRunLinkedText, type RepositoryRunFileLinkProps } from './RepositoryRunLinkedText';
import '@/styles/repository-run.css';

type Props = Pick<RepositoryRunFileLinkProps, 'onOpenFile'>;
type ConsoleTab = 'output' | 'problems' | 'summary';

export const RepositoryRunConsole: React.FC<Props> = ({ onOpenFile }) => {
  const run = useRepositoryRunStore((state) => state.runState);
  return run && <RunConsoleContent run={run} onOpenFile={onOpenFile} />;
};

const RunConsoleContent: React.FC<Props & { run: RepositoryRunStateDto }> = ({ run, onOpenFile: navigateToFile }) => {
  const { t, locale, language } = useI18n();
  const { onToast } = useRepositoryContext();
  const onStop = useRepositoryRunStore((state) => state.stopRun);
  const onBack = useRepositoryRunStore((state) => state.closeRunConsole);
  const readState = useAppStateReader();
  const onOpenFile: Props['onOpenFile'] =
    navigateToFile &&
    ((target) => {
      if (readState().repository.activeRepo !== run.repoPath) return;
      onBack();
      navigateToFile(target);
    });
  const tabId = useId();
  const [tab, setTab] = useState<ConsoleTab>('output');
  const [focusSequence, setFocusSequence] = useState<number>();
  useEffect(() => {
    setTab('output');
    setFocusSequence(undefined);
  }, [run.runId]);
  const lines = useMemo(() => cleanRepositoryRunLines(run.output), [run.output]);
  const entries = useMemo(() => createRunConsoleEntries(lines), [lines]);
  const problems = useMemo(() => parseRepositoryRunOutput(lines, (index) => run.steps[index]?.parser || 'none'), [lines, run.steps]);
  const errors = problems.filter((problem) => problem.severity === 'error');
  const warnings = problems.filter((problem) => problem.severity === 'warning');
  const cause = errors[0];
  const isRunning = run.status === 'running';
  const statusLabel =
    run.status === 'running'
      ? t('ui.repositoryRunConsole.running')
      : run.status === 'succeeded'
        ? t('ui.repositoryRunConsole.succeeded')
        : run.status === 'cancelled'
          ? t('ui.repositoryRunConsole.stopped')
          : t('ui.common.failed');
  const outputText = useMemo(() => lines.map((line) => line.text).join('\n'), [lines]);
  const problemsText = useMemo(
    () =>
      problems
        .map(
          (problem) =>
            `${problem.file ? `${problem.file}:${problem.line}:${problem.column}` : problem.severity.toUpperCase()} ${problem.message}${problem.count ? ` (×${problem.count})` : ''}`,
        )
        .join('\n'),
    [problems],
  );
  const copy = async (text: string, copiedMessage: string) => {
    const copied = await copyTextToClipboard(text);
    onToast(copied ? copiedMessage : t('ui.repositoryRunConsole.couldNotCopyToTheClipboard'), !copied);
  };
  const copyAction =
    tab === 'output'
      ? { text: outputText, label: t('ui.repositoryRunConsole.copyOutput'), message: t('ui.repositoryRunConsole.consoleOutputCopied') }
      : tab === 'problems'
        ? { text: problemsText, label: t('ui.repositoryRunConsole.copyProblems'), message: t('ui.repositoryRunConsole.problemsCopied') }
        : null;
  const showOutput = (sequence: number) => {
    setFocusSequence(sequence);
    setTab('output');
  };
  const createBug = (problem: RepositoryRunProblem) =>
    requestRepositoryTodoDraft({ repoPath: run.repoPath, input: buildRepositoryRunBugDraft(run, problem, language) });
  const copyBugInfo = (problem: RepositoryRunProblem) =>
    void copy(buildRepositoryRunBugInfo(run, problem, language), t('ui.repositoryRunConsole.bugInfoCopied'));
  return (
    <section className="repository-run-console">
      <header className="repository-run-console__header">
        <div>
          <div className="repository-run-console__title">
            <Terminal size={17} />
            {t('ui.runActions.' + run.action).toLocaleUpperCase(locale)}
          </div>
          <div className="repository-run-console__meta" title={run.repoPath}>
            {run.repoPath}
          </div>
        </div>
        <div className="repository-run-console__actions">
          <span className={`repository-run-console__status repository-run-console__status--${run.status}`}>{statusLabel}</span>
          {copyAction && (
            <button className="staging-tool-btn" onClick={() => void copy(copyAction.text, copyAction.message)} disabled={!copyAction.text}>
              <Copy size={13} />
              {copyAction.label}
            </button>
          )}
          {isRunning && (
            <button className="staging-tool-btn danger" onClick={onStop}>
              <Square size={13} />
              {t('ui.repositoryRunConsole.stop')}
            </button>
          )}
          <button className="staging-tool-btn" onClick={onBack}>
            {t('ui.repositoryRunConsole.backToRepository')}
          </button>
        </div>
      </header>
      <div className="repository-run-console__steps">
        {run.steps.map((step, index) => (
          <span key={`${step.label}-${index}`} className={index === run.activeStepIndex ? 'active' : ''}>
            {index + 1}. {step.label}
          </span>
        ))}
      </div>
      {cause && run.status === 'failed' && (
        <div className="repository-run-console__failure">
          <AlertCircle size={16} />
          <div>
            <strong>
              <RepositoryRunLinkedText text={cause.message} repoPath={run.repoPath} onOpenFile={onOpenFile} />
            </strong>
            <RepositoryRunProblemHint problem={cause} />
          </div>
          <button className="staging-tool-btn" onClick={() => setTab('problems')}>
            {t('ui.repositoryRunConsole.openProblems')}
          </button>
        </div>
      )}
      <div className="repository-run-console__tabs" role="tablist" aria-label={t('ui.repositoryRunConsole.runResult')}>
        {(['output', 'problems', 'summary'] as const).map((value) => (
          <button
            key={value}
            role="tab"
            id={`${tabId}-${value}`}
            aria-controls={`${tabId}-panel`}
            aria-selected={tab === value}
            className={tab === value ? 'active' : ''}
            onClick={() => setTab(value)}
          >
            {value === 'output' ? (
              t('ui.repositoryRunConsole.console')
            ) : value === 'problems' ? (
              <>
                <FileWarning size={13} />
                {t('ui.common.labelCount', { label: t('ui.repositoryRunConsole.problems'), count: problems.length.toLocaleString(locale) })}
              </>
            ) : (
              t('ui.repositoryRunConsole.summary')
            )}
          </button>
        ))}
        <span className="repository-run-console__counts">
          <span className="is-error">{t('ui.counts.errors', { count: errors.length, value: errors.length.toLocaleString(locale) })}</span>
          <span className="is-warning">{t('ui.counts.warnings', { count: warnings.length, value: warnings.length.toLocaleString(locale) })}</span>
        </span>
      </div>
      <div className="repository-run-console__tab-panel" id={`${tabId}-panel`} role="tabpanel" aria-labelledby={`${tabId}-${tab}`}>
        {tab === 'output' && (
          <RepositoryRunOutputPane
            key={run.runId}
            lines={lines}
            entries={entries}
            focusSequence={focusSequence}
            repoPath={run.repoPath}
            onOpenFile={onOpenFile}
          />
        )}
        {tab === 'problems' && (
          <RepositoryRunProblems
            problems={problems}
            onShowOutput={showOutput}
            onCreateBug={createBug}
            onCopyBugInfo={copyBugInfo}
            repoPath={run.repoPath}
            onOpenFile={onOpenFile}
          />
        )}
        {tab === 'summary' && (
          <div className="repository-run-console__summary">
            <dl>
              <div>
                <dt>{t('ui.repositoryRunConsole.action')}</dt>
                <dd>{t('ui.runActions.' + run.action)}</dd>
              </div>
              <div>
                <dt>{t('ui.repositoryRunConsole.status')}</dt>
                <dd>{statusLabel}</dd>
              </div>
              <div>
                <dt>{t('ui.repositoryRunConsole.steps')}</dt>
                <dd>{run.stepCount}</dd>
              </div>
              <div>
                <dt>{t('ui.repositoryRunConsole.started')}</dt>
                <dd>{new Date(run.startedAt).toLocaleString(locale)}</dd>
              </div>
              {run.finishedAt && (
                <div>
                  <dt>{t('ui.repositoryRunConsole.duration')}</dt>
                  <dd>
                    {t('ui.repositoryRunConsole.elapsedSeconds', {
                      seconds: ((run.finishedAt - run.startedAt) / 1000).toLocaleString(locale, { maximumFractionDigits: 1 }),
                    })}
                  </dd>
                </div>
              )}
              {run.exitCode !== undefined && (
                <div>
                  <dt>{t('ui.repositoryRunConsole.exitCode')}</dt>
                  <dd>{run.exitCode ?? t('utils.display.noValue')}</dd>
                </div>
              )}
            </dl>
            {run.message && <p>{run.message}</p>}
            <h3>{t('ui.repositoryRunConsole.detectedProblems')}</h3>
            <RepositoryRunProblems
              problems={problems}
              onShowOutput={showOutput}
              onCreateBug={createBug}
              onCopyBugInfo={copyBugInfo}
              repoPath={run.repoPath}
              onOpenFile={onOpenFile}
            />
          </div>
        )}
      </div>
    </section>
  );
};
