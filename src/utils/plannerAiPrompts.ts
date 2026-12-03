import type { AiCommitMessageLanguageDto } from '@/types/aiDtos';
import { utilsCatalogs } from '@/shared/localization/utilsCatalogs';
import { getLocale, normalizeAppLanguage, type AppLanguage } from '@/shared/languages';
import { utilityText } from '@/shared/utilityMessages';
import type { PlannerItem, PlannerProject } from '@/types/projectPlanner';

export type PlannerPromptItem = Pick<PlannerItem, 'title' | 'description' | 'priority' | 'status' | 'tags'>;
export type PlannerPromptLanguage = AppLanguage;

const PROMPT_PRIORITY_ORDER = { urgent: 0, high: 1, medium: 2, low: 3 } as const;

type PlannerPromptParams = {
  project: PlannerProject;
  items: PlannerPromptItem[];
  language: AiCommitMessageLanguageDto;
};

type PlannerPromptCopy = (typeof utilsCatalogs)['en']['plannerPrompt'];

export const resolvePlannerPromptLanguage = (language: AiCommitMessageLanguageDto): PlannerPromptLanguage => normalizeAppLanguage(language);

export const sortPlannerPromptItemsByPriority = <T extends Pick<PlannerPromptItem, 'priority'>>(items: T[]): T[] =>
  [...items].sort((left, right) => PROMPT_PRIORITY_ORDER[left.priority] - PROMPT_PRIORITY_ORDER[right.priority]);

const escapeXml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const formatPromptItem = (item: PlannerPromptItem, copy: PlannerPromptCopy, index: number): string[] => [
  `  <work_item index="${index + 1}">`,
  `    <title>${escapeXml(item.title.trim() || copy.labels.none)}</title>`,
  `    <status>${copy.statuses[item.status]}</status>`,
  `    <description>${escapeXml(item.description.trim() || copy.labels.none)}</description>`,
  `    <status_playbook>${copy.instructions[item.status]}</status_playbook>`,
  '  </work_item>',
];

const formatPromptProjectContext = (project: PlannerProject, copy: PlannerPromptCopy): string[] => [
  '<project_context>',
  `  <name>${escapeXml(project.name)}</name>`,
  `  <kind>${project.kind === 'repository' ? copy.repositoryProject : copy.plannedProject}</kind>`,
  `  <repository>${escapeXml(project.repoPath || copy.labels.noRepository)}</repository>`,
  ...(project.description.trim() ? [`  <description>${escapeXml(project.description.trim())}</description>`] : []),
  '</project_context>',
];

export const buildPlannerAgentPrompt = ({ project, items, language }: PlannerPromptParams): string => {
  const catalog = utilsCatalogs[resolvePlannerPromptLanguage(language)];
  const copy = catalog.plannerPrompt;
  return [
    '<agent_role>',
    copy.agentRole,
    '</agent_role>',
    '',
    '<operating_rules>',
    ...copy.operatingRules.map((rule, index) => `${index + 1}. ${rule}`),
    '</operating_rules>',
    '',
    ...formatPromptProjectContext(project, copy),
    '',
    '<work_items>',
    ...items.flatMap((item, index) => formatPromptItem(item, copy, index)),
    '</work_items>',
    '',
    '<definition_of_done>',
    ...copy.definitionOfDone.map((criterion, index) => `${index + 1}. ${criterion}`),
    '</definition_of_done>',
    '',
    '<final_response>',
    ...(language === 'auto' ? [] : [catalog.agentResponseLanguage]),
    ...copy.finalResponse.map((section) => `- ${section}`),
    '</final_response>',
  ].join('\n');
};

export const buildPlannerCommitNotes = ({ project, items, language }: PlannerPromptParams): string => {
  if (language === 'auto') {
    return items
      .map((item) => [item.title.trim(), item.description.trim()].filter(Boolean).join('\n'))
      .filter(Boolean)
      .join('\n\n');
  }
  const copy = utilsCatalogs[language].plannerPrompt;
  return [
    utilityText(language, 'plannerPrompt.labels.project', { name: project.name }),
    utilityText(language, 'plannerPrompt.labels.projectKind', { kind: project.kind === 'repository' ? copy.repositoryProject : copy.plannedProject }),
    utilityText(language, 'plannerPrompt.labels.repository', { path: project.repoPath || copy.labels.noRepository }),
    ...(project.description.trim() ? [utilityText(language, 'plannerPrompt.labels.projectDescription', { description: project.description.trim() })] : []),
    '',
    copy.labels.workItems,
    ...items.flatMap((item, index) => [
      utilityText(language, 'plannerPrompt.labels.title', {
        number: (index + 1).toLocaleString(getLocale(language)),
        title: item.title.trim() || copy.labels.none,
      }),
      utilityText(language, 'plannerPrompt.labels.description', { description: item.description.trim() || copy.labels.none }),
    ]),
  ].join('\n');
};
