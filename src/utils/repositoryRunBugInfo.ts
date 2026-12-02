import { createLanguageTranslations, type AppLanguage } from '@/i18nCore';
import type { RepositoryRunStateDto } from '@/types/repositoryRun';
import { normalizeTerminalText } from '@/shared/terminalText';
import { repositoryRunParserLabel, repositoryRunToolLabel } from './repositoryRunPresentation';
import { cleanRepositoryRunLines } from './repositoryRunMessages';
import type { RepositoryRunProblem } from './repositoryRunOutput';

export function getRepositoryRunProblemHint(problem: RepositoryRunProblem, language: AppLanguage): string {
  const { t } = createLanguageTranslations(language);
  const port = problem.message.match(/\bport\s+(\d+)/i)?.[1];
  switch (problem.hint) {
    case 'port-in-use':
      return port ? t('utils.runReport.otherServerOnPort', { port }) : t('utils.runReport.otherServer');
    case 'engine-mismatch':
      return t('utils.runReport.engineMismatch');
    case 'missing-command':
      return t('utils.runReport.missingCommand');
    case 'missing-dependency':
      return t('utils.runReport.missingDependency');
    default:
      return '';
  }
}

/** Copy the complete available diagnostic and step output without the planner draft's field limits. */
export function buildRepositoryRunBugInfo(run: RepositoryRunStateDto, problem: RepositoryRunProblem, language: AppLanguage): string {
  const { t, locale } = createLanguageTranslations(language);
  const stepIndex = problem.stepIndex ?? run.output.find((line) => line.sequence === problem.sequence)?.stepIndex;
  const step = stepIndex === undefined ? undefined : run.steps[stepIndex];
  const location = problem.file
    ? problem.file + (problem.line ? `:${problem.line}${problem.column ? `:${problem.column}` : ''}` : '')
    : t('utils.runReport.noLocation');
  const hint = getRepositoryRunProblemHint(problem, language);
  const output = cleanRepositoryRunLines(run.output.filter((line) => line.stepIndex === stepIndex))
    .map((line) => line.text)
    .join('\n');
  const severity = { error: t('utils.runReport.error'), warning: t('utils.runReport.warning'), info: t('utils.runReport.information') }[problem.severity];
  const status = {
    running: t('utils.runReport.running'),
    succeeded: t('utils.runReport.succeeded'),
    failed: t('utils.runReport.failed'),
    cancelled: t('utils.runReport.stopped'),
  }[run.status];
  const section = (label: string, value: string) => `${label}\n${normalizeTerminalText(value)}`;
  const empty = t('utils.display.noValue');
  const stepName =
    stepIndex === undefined ? empty : t('utils.runReport.numberedStep', { number: (stepIndex + 1).toLocaleString(locale), label: step?.label || empty });

  return [
    section(t('utils.runReport.message'), problem.message),
    t('utils.runReport.severity', { severity }),
    ...(problem.tool ? [t('utils.runReport.tool', { tool: normalizeTerminalText(repositoryRunToolLabel(problem.tool, t)) })] : []),
    t('utils.runReport.occurrences', { count: (problem.count ?? 1).toLocaleString(locale) }),
    section(t('utils.runReport.fileLocation'), location),
    ...(hint ? [section(t('utils.runReport.hint'), hint)] : []),
    section(t('utils.runReport.technicalDetails'), problem.details?.join('\n') || t('utils.runReport.noDetails')),
    section(t('utils.runReport.repository'), run.repoPath),
    section(t('utils.runReport.actionStep'), t('utils.runReport.actionStepValue', { action: t('ui.runActions.' + run.action), step: stepName })),
    section(t('utils.runReport.executedCommand'), step?.command || t('utils.runReport.unavailable')),
    ...(step?.shell ? [t('utils.runReport.shell', { shell: step.shell })] : []),
    ...(step ? [t('utils.runReport.parser', { parser: repositoryRunParserLabel(step.parser, t) })] : []),
    t('utils.runReport.runId', { id: normalizeTerminalText(run.runId) }),
    t('utils.runReport.status', { status }),
    t('utils.runReport.started', { time: new Date(run.startedAt).toISOString() }),
    ...(run.finishedAt !== undefined ? [t('utils.runReport.finished', { time: new Date(run.finishedAt).toISOString() })] : []),
    ...(run.exitCode !== undefined ? [t('utils.runReport.exitCode', { code: run.exitCode ?? empty })] : []),
    ...(run.message ? [section(t('utils.runReport.runMessage'), run.message)] : []),
    section(t('utils.runReport.availableStepOutput'), output || t('utils.runReport.noLog')),
  ].join('\n\n');
}
