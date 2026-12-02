import { nativeMessage } from '../nativeMessage';
import { NativeMessageError } from '../../../src/shared/nativeTranslation';
import {
  FEEDBACK_REPORT_AREAS,
  FEEDBACK_TITLE_MAX,
  FEEDBACK_TEXT_MAX,
  FEEDBACK_DIAGNOSTICS_MAX,
  type FeedbackReportAreaDto,
  type FeedbackReportInputDto,
} from '../../../src/types/feedbackDtos';
import { redactGitSensitiveText } from '../../git/GitErrorFormatter';
import { buildFeedbackFallback, type FeedbackFormField } from './feedbackReportFallback';

export type FeedbackEnvironment = {
  appVersion: string;
  platform: string;
  appArea?: string;
};

export type PreparedFeedbackReport = {
  title: string;
  body: string;
  label: string;
  fallbackUrl: string;
  browserPreview: { title: string; body: string; truncated: boolean };
  diagnosticsIncluded: boolean;
};

const categoryConfig = {
  bug: { prefix: '[Bug]:', label: 'bug', template: 'bug_report.yml' },
  feature: { prefix: '[Feature]:', label: 'enhancement', template: 'feature_request.yml' },
  question: { prefix: '[Question]:', label: 'question', template: 'question.yml' },
} as const;

const secretPatterns: RegExp[] = [
  /\b(?:github_pat_[a-z0-9_-]+|gh[pousr]_[a-z0-9_-]+|glpat-[a-z0-9_-]+)\b/gi,
  /\b(?:sk-(?:proj-|svcacct-|ant-api\d{2,}-|or-v1-)?|gsk_|hf_|r8_|xai-|pplx-)[a-z0-9_\-]{16,}\b/gi,
  /\bAIza[a-z0-9_-]{30,}\b/gi,
  /\beyJ[a-z0-9_-]{8,}\.[a-z0-9_-]{8,}\.[a-z0-9_-]{8,}\b/gi,
  /\b(?:api[_-]?key|secret|token|password|passwd)\b\s*[:=]\s*["']?[^\s"']{12,}["']?/gi,
];

export const redactFeedbackText = (value: unknown, redactPaths = false): string => {
  let text = redactGitSensitiveText(value).replace(/\[REDACTED\]/g, '[REDACTED_SECRET]');
  for (const pattern of secretPatterns) text = text.replace(pattern, '[REDACTED_SECRET]');
  if (redactPaths) {
    text = text.replace(/\b[A-Za-z]:\\(?:[^\s<>:"|?*]+\\)*[^\s<>:"|?*]*/g, '[REDACTED_PATH]');
    text = text.replace(/\/(?:Users|home|var|tmp)\/(?:[^\s/]+\/)*[^\s]*/g, '[REDACTED_PATH]');
  }
  return text;
};

const requiredText = (value: unknown, label: string, max = FEEDBACK_TEXT_MAX, redactPaths = false): string => {
  const normalized = redactFeedbackText(value, redactPaths).trim();
  if (!normalized) throw new NativeMessageError('backend.repositoryPathSafety.labelRequired', { label });
  return normalized.slice(0, max);
};

const optionalText = (value: unknown, max = FEEDBACK_TEXT_MAX): string => redactFeedbackText(value).trim().slice(0, max);

const normalizedArea = (value: unknown): FeedbackReportAreaDto =>
  FEEDBACK_REPORT_AREAS.includes(value as FeedbackReportAreaDto) ? (value as FeedbackReportAreaDto) : 'Other';

const markdownValue = (value: string): string => value.replace(/```/g, '``\u200b`');

const areaKeys: Record<FeedbackReportAreaDto, string> = {
  'Repository workspace': 'feedback.areas.workspace',
  'Commit graph': 'feedback.areas.graph',
  'Staging and commits': 'feedback.areas.staging',
  'Diff viewer': 'feedback.areas.diff',
  'Conflict resolver': 'feedback.areas.conflict',
  'GitHub integration': 'feedback.areas.github',
  'Release creator': 'feedback.areas.release',
  'Project planning': 'feedback.areas.planner',
  Settings: 'feedback.areas.settings',
  'Packaging and auto-update': 'feedback.areas.packaging',
  Other: 'feedback.areas.other',
};

const environmentMarkdown = (environment: FeedbackEnvironment, area: FeedbackReportAreaDto, source: string): string =>
  nativeMessage('feedback.environmentDetails', {
    version: environment.appVersion,
    platform: environment.platform,
    area: nativeMessage(areaKeys[area]),
    source,
  });

const formArea = (category: FeedbackReportInputDto['category'], area: FeedbackReportAreaDto): string => {
  if (category === 'question') {
    if (area === 'GitHub integration') return 'GitHub authentication or pull requests';
    if (area === 'Release creator') return 'Releases';
    if (area === 'Project planning') return 'Project planning API/MCP';
    if (area === 'Packaging and auto-update') return 'Installation or updates';
    if (['Repository workspace', 'Commit graph', 'Staging and commits', 'Diff viewer', 'Conflict resolver'].includes(area)) return 'Git workflow';
    return 'Other / Andere';
  }
  if (area === 'GitHub integration') return category === 'feature' ? 'GitHub workflows' : 'GitHub authentication';
  if (area === 'Project planning') return 'Project planning API/MCP';
  if (area === 'Packaging and auto-update') return 'Packaging, install, or auto-update';
  if (area === 'Other') return 'Other / Andere';
  return area;
};

export function prepareFeedbackReport(input: FeedbackReportInputDto, environment: FeedbackEnvironment): PreparedFeedbackReport {
  if (!input || !Object.prototype.hasOwnProperty.call(categoryConfig, input.category))
    throw new NativeMessageError('backend.feedbackReport.invalidFeedbackCategory');
  if (input.submissionMode !== 'manual') throw new NativeMessageError('backend.feedbackReport.onlyManualFeedbackReportsSupported');
  const config = categoryConfig[input.category];
  const area = normalizedArea(input.area);
  const source = input.source === 'error-toast' ? nativeMessage('feedback.errorToast') : nativeMessage('feedback.areas.settings');
  const environmentBlock = environmentMarkdown(environment, area, source);
  const fields: FeedbackFormField[] = [];
  let description: string;
  let diagnostics = '';
  const add = (id: string, heading: string, value: unknown, required = false) => {
    const text = required ? requiredText(value, heading) : optionalText(value);
    if (text) fields.push({ id, heading, value: text });
    return text;
  };
  if (input.category === 'bug') {
    description = add('actual', nativeMessage('backend.feedbackReport.actualBehavior'), input.actual, true);
    add('steps', nativeMessage('backend.feedbackReport.stepsReproduce'), input.steps);
    add('expected', nativeMessage('backend.feedbackReport.expectedBehavior'), input.expected);
    diagnostics = optionalText(input.diagnostics, FEEDBACK_DIAGNOSTICS_MAX);
  } else if (input.category === 'feature') {
    description = add('problem', nativeMessage('backend.feedbackReport.ideaOpportunity'), input.problem, true);
    add('workflow', nativeMessage('backend.feedbackReport.desiredWorkflow'), input.desiredWorkflow);
    add('proposal', nativeMessage('backend.feedbackReport.proposedSolution'), input.proposal);
    add('value', nativeMessage('backend.feedbackReport.userValue'), input.value);
  } else {
    description = add('question', nativeMessage('feedback.question'), input.question, true);
    add('context', nativeMessage('feedback.context'), input.context);
    add('tried', nativeMessage('backend.feedbackReport.whatIAlreadyTried'), input.tried);
  }
  const stripPrefix = (value: string) => value.replace(/^\[(?:Bug|Feature|Question)\]:\s*/i, '').trim();
  const firstLine = (value: string) =>
    value
      .split(/\r?\n/)
      .map((line) => stripPrefix(line.trim()))
      .find(Boolean) || '';
  const rawTitle = firstLine(optionalText(input.title, FEEDBACK_TITLE_MAX)) || firstLine(description);
  const title = `${config.prefix} ${Array.from(rawTitle)
    .slice(0, FEEDBACK_TITLE_MAX - config.prefix.length - 1)
    .join('')}`;
  fields.push({ id: 'environment', heading: nativeMessage('feedback.environment'), value: environmentBlock });
  const body = [
    ...fields.map((field) => `## ${field.heading}\n${field.value}`),
    ...(diagnostics ? [`## ${nativeMessage('feedback.diagnostics')}\n\`\`\`text\n${markdownValue(diagnostics)}\n\`\`\``] : []),
  ].join('\n\n');
  const browser = buildFeedbackFallback(config.template, title, [
    ...fields,
    {
      id: input.category === 'question' ? 'area' : 'affected-area',
      heading: nativeMessage('backend.feedbackReport.affectedArea'),
      value: formArea(input.category, area),
    },
  ]);
  return {
    title,
    body,
    label: config.label,
    fallbackUrl: browser.url,
    browserPreview: { title: browser.title, body: browser.body, truncated: browser.truncated },
    diagnosticsIncluded: Boolean(diagnostics),
  };
}
