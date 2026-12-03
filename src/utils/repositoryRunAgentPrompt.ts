import { utilsCatalogs } from '@/shared/localization/utilsCatalogs';
import type { AppLanguage } from '@/i18nCore';
import { createEmptyRepositoryRunConfig } from '@/types/repositoryRun';

type RepositoryRunAgentPromptParams = {
  language: AppLanguage;
  repositoryPath: string;
};

const EMPTY_CONFIG_TEMPLATE = JSON.stringify(createEmptyRepositoryRunConfig(), null, 2);

const escapeXml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const getConfigPath = (repositoryPath: string): string => {
  const root = repositoryPath.replace(/[\\/]+$/, '');
  const separator = root.includes('\\') ? '\\' : '/';
  return `${root}${separator}.Open-Git-Control${separator}run.json`;
};

export const buildRepositoryRunAgentPrompt = ({ language, repositoryPath }: RepositoryRunAgentPromptParams): string => {
  const catalog = utilsCatalogs[language];
  const copy = catalog.runPrompt;
  const configPath = getConfigPath(repositoryPath);
  const stepExample = {
    id: 'unique-step-id',
    label: copy.stepLabel,
    parser: 'none',
    windows: { shell: 'powershell', command: copy.windowsCommand },
    macos: { shell: 'zsh', command: copy.macosCommand },
    linux: { shell: 'bash', command: copy.linuxCommand },
  };
  const { exampleTag, templateTag } = copy;

  return [
    '<task>',
    copy.task,
    catalog.agentResponseLanguage,
    '</task>',
    '',
    '<repository_context>',
    `  <repository_root>${escapeXml(repositoryPath)}</repository_root>`,
    `  <target_file>${escapeXml(configPath)}</target_file>`,
    '</repository_context>',
    '',
    '<procedure>',
    ...copy.procedure.map((instruction, index) => `${index + 1}. ${instruction}`),
    '</procedure>',
    '',
    '<format_rules>',
    ...copy.rules.map((rule, index) => `${index + 1}. ${rule}`),
    '</format_rules>',
    '',
    `<${exampleTag}>`,
    copy.exampleTitle,
    '```json',
    JSON.stringify(stepExample, null, 2),
    '```',
    `</${exampleTag}>`,
    '',
    `<${templateTag}>`,
    copy.templateTitle,
    '```json',
    EMPTY_CONFIG_TEMPLATE,
    '```',
    `</${templateTag}>`,
  ].join('\n');
};
