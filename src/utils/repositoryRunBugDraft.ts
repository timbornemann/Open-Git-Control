import { createLanguageTranslations, type AppLanguage } from '@/i18nCore';
import type { PlannerItemInput } from '@/types/projectPlanner';
import type { RepositoryRunStateDto } from '@/types/repositoryRun';
import { normalizeTerminalText } from '@/shared/terminalText';
import { cleanRepositoryRunLines } from './repositoryRunMessages';
import type { RepositoryRunProblem } from './repositoryRunOutput';

export const BUG_DRAFT_LOG_MAX_LINES = 40;
export const BUG_DRAFT_LOG_MAX_CHARACTERS = 6_000;
const clip = (value: string, limit: number) => (value.length > limit ? `${value.slice(0, limit - 1)}…` : value);

function logExcerpt(run: RepositoryRunStateDto, problem: RepositoryRunProblem, stepIndex: number | undefined, language: AppLanguage): string {
  const lines = cleanRepositoryRunLines(run.output)
    .filter((line) => line.stepIndex === stepIndex)
    .flatMap((line) => line.text.split('\n').map((text) => ({ sequence: line.sequence, text })));
  const index = lines.findIndex((line) => line.sequence === problem.sequence);
  const start = index < 0 ? Math.max(0, lines.length - BUG_DRAFT_LOG_MAX_LINES) : Math.max(0, index - 8);
  const selected = lines.slice(start, start + BUG_DRAFT_LOG_MAX_LINES);
  const text = selected.map((line) => clip(line.text, 500)).join('\n');
  const shortened =
    start > 0 || start + selected.length < lines.length || selected.some((line) => line.text.length > 500) || text.length > BUG_DRAFT_LOG_MAX_CHARACTERS;
  const marker = createLanguageTranslations(language).t('utils.runReport.truncated');
  const bounded = text
    .split('\n')
    .slice(0, BUG_DRAFT_LOG_MAX_LINES - 1)
    .join('\n');
  return shortened ? bounded.slice(0, BUG_DRAFT_LOG_MAX_CHARACTERS - marker.length) + marker : text;
}

/** Capture a bounded, editable snapshot without creating or changing a planner item. */
export function buildRepositoryRunBugDraft(run: RepositoryRunStateDto, problem: RepositoryRunProblem, language: AppLanguage): PlannerItemInput {
  const { t } = createLanguageTranslations(language);
  const message = normalizeTerminalText(problem.message).trim();
  const stepIndex = problem.stepIndex ?? run.output.find((line) => line.sequence === problem.sequence)?.stepIndex;
  const step = stepIndex === undefined ? undefined : run.steps[stepIndex];
  const location = problem.file
    ? normalizeTerminalText(problem.file) + (problem.line ? `:${problem.line}${problem.column ? `:${problem.column}` : ''}` : '')
    : t('utils.runReport.noLocation');
  const excerpt = logExcerpt(run, problem, stepIndex, language);
  const action = t('ui.runActions.' + run.action);
  const stepLabel = clip(normalizeTerminalText(step?.label || t('utils.runReport.emptyValue')), 160);
  const section = (label: string, value: string) => `${label}\n${value}`;
  return {
    title: clip(message.replace(/\s+/g, ' ') || t('utils.runReport.consoleError'), 240),
    description: [
      section(t('utils.runReport.errorMessage'), clip(message, 3_000)),
      section(t('utils.runReport.fileLocation'), clip(location, 2_000)),
      section(t('utils.runReport.executedCommand'), step?.command ? clip(normalizeTerminalText(step.command), 4_000) : t('utils.runReport.unavailable')),
      section(t('utils.runReport.repository'), clip(run.repoPath, 1_000)),
      section(
        t('utils.runReport.actionStep'),
        step?.shell
          ? t('utils.runReport.actionStepWithShell', { action, step: stepLabel, shell: step.shell })
          : t('utils.runReport.actionStepValue', { action, step: stepLabel }),
      ),
      section(t('utils.runReport.excerpt'), excerpt || t('utils.runReport.noLog')),
    ].join('\n\n'),
    priority: 'medium',
    status: 'bug',
    tags: [t('ui.plannerDefaultTags.bug')],
  };
}
