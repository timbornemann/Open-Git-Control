import { APP_LANGUAGES, isAppLanguage, languageMetadata, normalizeAppLanguage } from '@/shared/languages';
import { utilsCatalogs } from '@/shared/localization/utilsCatalogs';
import type { AiCommitMessageLanguageDto, AiCommitMessageStyleDto } from '@/types/aiDtos';
import type { CatalogTranslateFn } from '@/i18n';

type Translate = CatalogTranslateFn;

export const getCommitMessageStyleLabel = (style: AiCommitMessageStyleDto, t: Translate): string => {
  switch (style) {
    case 'plain':
      return t('commitMessage.styles.plain');
    case 'detailed':
      return t('commitMessage.styles.detailed');
    case 'conventional':
    default:
      return t('commitMessage.styles.conventional');
  }
};

export const getCommitMessageLanguageLabel = (language: AiCommitMessageLanguageDto, t: Translate): string => {
  if (!isAppLanguage(language)) return t('commitMessage.languages.auto');
  const { name, nameKey } = languageMetadata[language];
  return nameKey ? t(nameKey) : name;
};

export const getCommitMessageLanguageOptions = (t: Translate): Array<{ value: AiCommitMessageLanguageDto; label: string }> => [
  { value: 'auto', label: getCommitMessageLanguageLabel('auto', t) },
  ...APP_LANGUAGES.map((value) => ({ value, label: getCommitMessageLanguageLabel(value, t) })),
];

export const getCommitMessageStyleOptions = (t: Translate): Array<{ value: AiCommitMessageStyleDto; label: string }> => [
  { value: 'conventional', label: getCommitMessageStyleLabel('conventional', t) },
  { value: 'plain', label: getCommitMessageStyleLabel('plain', t) },
  { value: 'detailed', label: getCommitMessageStyleLabel('detailed', t) },
];

export const getCommitMessageStyleExample = (
  style: AiCommitMessageStyleDto,
  language: AiCommitMessageLanguageDto,
  t: Translate,
): { title: string; description: string } => {
  const examples = utilsCatalogs[normalizeAppLanguage(language)].commitExamples;

  if (style === 'plain') {
    return { title: examples.plain.title, description: t('commitMessage.examples.plainDescriptionHint') };
  }

  if (style === 'detailed') {
    return { ...examples.detailed };
  }

  return { ...examples.conventional };
};

export const formatCommitMessageStyleExample = (style: AiCommitMessageStyleDto, language: AiCommitMessageLanguageDto, t: Translate): string => {
  const example = getCommitMessageStyleExample(style, language, t);
  const description = example.description.trim();
  return description ? `${example.title}\n\n${description}` : example.title;
};
