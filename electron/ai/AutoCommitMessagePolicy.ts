import { APP_LANGUAGES, mapLanguages, normalizeAppLanguage } from '../../src/shared/languages';
import { nativeText, NativeMessageError } from '../../src/shared/nativeTranslation';
import type { AppSettings } from '../settings';
import type { AutoCommitChange } from './AutoCommitPlanTypes';
import type { CommitMessage } from './aiServiceTypes';
import { buildCommitMessageLanguageInstruction, buildCommitMessageStyleInstruction } from './commitMessageGenerator';

export type CommitPolicy = Pick<AppSettings, 'aiCommitMessageStyle' | 'aiCommitMessageLanguage' | 'commitSignoffByDefault'>;
const imperativeVerbs = mapLanguages(
  (language) =>
    new Set(
      nativeText(language, 'commit.imperativeVerbs')
        .split('|')
        .map((word) => word.trim().toLowerCase())
        .filter(Boolean),
    ),
);
const CONVENTIONAL = /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore)(\([^\r\n():]+\))?!?: \S.+$/;
const containsControl = (text: string, multiline = false) => [...text].some((char) => char.charCodeAt(0) < 32 && !(multiline && /[\t\r\n]/.test(char)));

export const commitPolicyPrompt = (settings: CommitPolicy): string =>
  [
    buildCommitMessageLanguageInstruction(normalizeAppLanguage(settings.aiCommitMessageLanguage)),
    buildCommitMessageStyleInstruction(settings.aiCommitMessageStyle, settings.aiCommitMessageLanguage),
    'Title: nonempty, imperative, at most 72 Unicode characters, no newline or trailing period.',
    'Description: factual, at most 2000 characters. Do not invent intent or claim tests passed.',
    'Do not add Signed-off-by trailers; Git handles sign-off.',
  ].join('\n');

export function validatePlannedMessage(value: unknown, settings: CommitPolicy): CommitMessage {
  if (!value || typeof value !== 'object') throw new NativeMessageError('backend.autoCommitMessagePolicy.missingCommitMessage');
  const { title, description } = value as Record<string, unknown>;
  if (typeof title !== 'string' || !title.trim() || [...title.trim()].length > 72 || containsControl(title) || title.trim().endsWith('.')) {
    throw new NativeMessageError('backend.autoCommitMessagePolicy.commitTitleMustSingleNonemptyLineMost72');
  }
  if (typeof description !== 'string' || description.length > 2000 || containsControl(description, true) || /(?:^|\n)Signed-off-by:/i.test(description)) {
    throw new NativeMessageError('backend.autoCommitMessagePolicy.invalidCommitDescription');
  }
  if (settings.aiCommitMessageStyle === 'conventional' && !CONVENTIONAL.test(title.trim()))
    throw new NativeMessageError('backend.autoCommitMessagePolicy.useConfiguredConventionalCommitFormat');
  if (settings.aiCommitMessageStyle !== 'conventional' && CONVENTIONAL.test(title.trim()))
    throw new NativeMessageError('backend.autoCommitMessagePolicy.configuredStyleDoesNotUseConventionalCommitPrefix');
  // Catch clear language violations without rejecting identifiers, proper names
  // or short neutral titles. The prompt covers cases that cannot be proved locally.
  const firstWord = title
    .replace(/^[^:]+:\s*/, '')
    .trim()
    .split(/\s+/)[0]
    .toLowerCase();
  const language = normalizeAppLanguage(settings.aiCommitMessageLanguage);
  if (!imperativeVerbs[language].has(firstWord) && APP_LANGUAGES.some((candidate) => imperativeVerbs[candidate].has(firstWord)))
    throw new NativeMessageError('backend.autoCommitMessagePolicy.useConfiguredCommitLanguage');
  return { title: title.trim(), description: description.replace(/\r\n/g, '\n').trim() };
}

export function fallbackPlannedMessage(changes: AutoCommitChange[], settings: CommitPolicy): CommitMessage {
  const language = normalizeAppLanguage(settings.aiCommitMessageLanguage);
  const title = nativeText(language, 'commit.title');
  const counts = new Map<string, number>();
  for (const change of changes) counts.set(change.status[0], (counts.get(change.status[0]) || 0) + 1);
  const stats = [...counts]
    .map(([kind, count]) => {
      const key = ['A', 'M', 'D', 'R', 'T'].includes(kind) ? 'commit.status.' + kind : 'commit.unknownStatus';
      return nativeText(language, 'commit.stat', { count, status: nativeText(language, key) });
    })
    .join(', ');
  const paths = [...new Set(changes.map((change) => change.path))];
  const detail = nativeText(language, 'commit.files', { count: paths.length, stats });
  return {
    title: settings.aiCommitMessageStyle === 'conventional' ? `chore: ${title}` : title,
    description:
      settings.aiCommitMessageStyle === 'plain'
        ? ''
        : [detail, ...paths.slice(0, 8).map((file) => `- ${[...file].map((char) => (char.charCodeAt(0) < 32 ? ' ' : char)).join('')}`)]
            .join('\n')
            .slice(0, 2000),
  };
}
