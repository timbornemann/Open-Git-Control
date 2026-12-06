import { APP_LANGUAGES, DEFAULT_LANGUAGE, mapLanguages, normalizeAppLanguage, type AppLanguage } from '../../src/shared/languages';
import { nativeText } from '../../src/shared/nativeTranslation';
import type { AiCommitMessageLanguage, AiCommitMessageStyle, AppSettings } from '../settings';
import { getTopDirectory, type FileChangeType } from './gitStatusSnapshot';
import type { AiProviderClient } from './AiProviderClient';
import type { CommitMessage, SnapshotFile } from './aiServiceTypes';
import { parseJsonFromText, safeString } from './jsonResponse';
import { CHAT_TIMEOUT_MS, runProviderText } from './providerText';

const MAX_USER_COMMIT_NOTES_CHARS = 8_000;
const MAX_COMMIT_DESCRIPTION_CHARS = 2_000;
const imperativeVerbs = mapLanguages(
  (language) =>
    new Set(
      nativeText(language, 'commit.imperativeVerbs')
        .split('|')
        .map((word) => word.trim().toLowerCase())
        .filter(Boolean),
    ),
);

export function clipCommitTitle(title: string, language: AppLanguage = DEFAULT_LANGUAGE): string {
  const normalized = title.replace(/\s+/g, ' ').trim();
  if (!normalized) return nativeText(language, 'commit.fallback.empty');
  if (normalized.length <= 72) return normalized;
  return normalized.slice(0, 72).trimEnd();
}

export function normalizeUserCommitNotes(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, MAX_USER_COMMIT_NOTES_CHARS);
}

export function normalizeCommitDescription(value: unknown): string {
  return safeString(value, '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim()
    .slice(0, MAX_COMMIT_DESCRIPTION_CHARS);
}

export function buildCommitMessageStyleInstruction(style: AiCommitMessageStyle, language: AiCommitMessageLanguage = 'auto'): string {
  const exampleLanguage = normalizeAppLanguage(language);
  if (style === 'plain') {
    return [
      'Style: plain.',
      'Use a short imperative title without a Conventional Commits prefix.',
      'Keep the description empty unless it adds important context.',
      nativeText(exampleLanguage, 'commit.examples.plain'),
    ].join(' ');
  }

  if (style === 'detailed') {
    return [
      'Style: detailed.',
      'Use a concise imperative title and a useful description with 1-4 short lines when the input contains multiple concrete details.',
      'Do not pad the description.',
      nativeText(exampleLanguage, 'commit.examples.detailedTitle'),
      nativeText(exampleLanguage, 'commit.examples.detailedDescription'),
    ].join(' ');
  }

  return [
    'Style: Conventional Commits.',
    'Use "type(scope): summary" when the scope is clear, otherwise "type: summary".',
    'Allowed types: feat, fix, docs, style, refactor, perf, test, build, ci, chore.',
    nativeText(exampleLanguage, 'commit.examples.conventional'),
  ].join(' ');
}

export function buildCommitMessageLanguageInstruction(language: AiCommitMessageLanguage): string {
  if (language !== 'auto') return `${nativeText(language, 'commit.instruction')} Use that language for the commit message regardless of the input language.`;
  return 'Language: auto. Preserve the language of the user notes. Prefer English when the notes mix languages.';
}

export function hasMismatchedCommitTitleLanguage(title: string, language: AppLanguage): boolean {
  // Only flag known verbs from another language. Identifiers and short neutral titles remain valid.
  const firstWord = title
    .replace(/^[^:]+:\s*/, '')
    .trim()
    .split(/\s+/)[0]
    .toLowerCase();
  // In Chinese the object normally follows the verb without a space.
  const startsWithVerb = (candidate: AppLanguage) =>
    imperativeVerbs[candidate].has(firstWord) || [...imperativeVerbs[candidate]].some((verb) => /^\p{Script=Han}+$/u.test(verb) && firstWord.startsWith(verb));
  return !startsWithVerb(language) && APP_LANGUAGES.some(startsWithVerb);
}

export function buildFallbackCommitMessage(
  batch: Array<{ path: string; changeType: FileChangeType; additions: number; deletions: number }>,
  language: AppLanguage = DEFAULT_LANGUAGE,
): CommitMessage {
  if (!Array.isArray(batch) || batch.length === 0) {
    return { title: nativeText(language, 'commit.fallback.empty'), description: '' };
  }

  const weightedScopeCounts = new Map<string, number>();
  const typeCounts = new Map<FileChangeType, number>();
  for (const file of batch) {
    const scope = getTopDirectory(file.path);
    const weight = Math.max(1, file.additions + file.deletions);
    weightedScopeCounts.set(scope, (weightedScopeCounts.get(scope) || 0) + weight);
    typeCounts.set(file.changeType, (typeCounts.get(file.changeType) || 0) + 1);
  }

  const sortedScopes = [...weightedScopeCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([scope]) => scope);
  const primaryScope = sortedScopes[0] || 'repo';

  const dominantType = [...typeCounts.entries()].sort((a, b) => b[1] - a[1]).map(([type]) => type)[0] || 'other';
  const hasMixedTypes = typeCounts.size > 1;

  const action = hasMixedTypes
    ? 'update'
    : dominantType === 'deleted'
      ? 'remove'
      : dominantType === 'renamed'
        ? 'rename'
        : dominantType === 'added' || dominantType === 'untracked'
          ? 'add'
          : 'update';

  const summary = nativeText(language, 'commit.fallback.files.' + action, { count: batch.length });
  const title = clipCommitTitle(`chore(${primaryScope}): ${summary}`, language);

  const needsDescription = hasMixedTypes || sortedScopes.length > 1;
  const description = needsDescription ? nativeText(language, 'commit.fallback.covers', { scopes: sortedScopes.slice(0, 3).join(', ') }) : '';

  return { title, description };
}

export function buildFallbackCommitMessageFromNotes(notes: string, style: AiCommitMessageStyle, language: AppLanguage = DEFAULT_LANGUAGE): CommitMessage {
  const firstUsefulLine = notes
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*]\s+/, '').trim())
    .find(Boolean);

  const summary = (firstUsefulLine || '')
    .replace(/[.!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  const lowerSummary = summary ? summary.charAt(0).toLowerCase() + summary.slice(1) : nativeText(language, 'commit.fallback.notes');
  const title = style === 'conventional' ? clipCommitTitle(`chore: ${lowerSummary}`, language) : clipCommitTitle(lowerSummary, language);

  const description = normalizeCommitDescription(notes);
  return {
    title,
    description: description === firstUsefulLine ? '' : description,
  };
}

export async function generateCommitMessageWithAi(
  providerClient: AiProviderClient,
  settings: AppSettings,
  batch: SnapshotFile[],
  getGeminiApiKey: () => string,
  shouldCancel?: () => boolean,
  timeoutMs = CHAT_TIMEOUT_MS,
  getOpenAiApiKey: () => string = () => '',
): Promise<CommitMessage> {
  const systemPrompt = [
    'You write concise and factual git commit messages.',
    'Return strict JSON only: {"title": string, "description": string}.',
    'Title must be imperative, <=72 chars, no trailing period.',
    'Title must cover the full batch, not just one file.',
    'Only use single-file specific wording when the batch has exactly one file.',
    'If uncertain, use a safer and broader summary instead of inventing details.',
    'Description should be short and only included when it adds essential context.',
    buildCommitMessageLanguageInstruction(settings.aiCommitMessageLanguage),
    buildCommitMessageStyleInstruction(settings.aiCommitMessageStyle, settings.aiCommitMessageLanguage),
  ].join(' ');

  const userPrompt = [
    'Files in this commit:',
    ...batch.flatMap((file) => {
      const keyChanges = file.keyChanges.length > 0 ? file.keyChanges : [file.preview];
      return [
        `- path: ${file.path}`,
        `  type: ${file.changeType}, stats: +${file.additions}/-${file.deletions}, binary: ${file.isBinary ? 'yes' : 'no'}`,
        ...keyChanges.slice(0, 6).map((line) => `  key_change: ${line}`),
      ];
    }),
    'Return JSON only.',
  ].join('\n');

  try {
    const raw = await runProviderText(providerClient, settings, systemPrompt, userPrompt, getGeminiApiKey, shouldCancel, timeoutMs, getOpenAiApiKey);
    const parsed = parseJsonFromText(raw) || {};
    const titleRaw = safeString(parsed.title, '').trim();
    if (!titleRaw) {
      return buildFallbackCommitMessage(batch, normalizeAppLanguage(settings.aiCommitMessageLanguage));
    }
    const description = safeString(parsed.description, '').trim();
    return { title: clipCommitTitle(titleRaw), description };
  } catch {
    return buildFallbackCommitMessage(batch, normalizeAppLanguage(settings.aiCommitMessageLanguage));
  }
}

export async function generateCommitMessageFromUserNotes(
  providerClient: AiProviderClient,
  settings: AppSettings,
  getGeminiApiKey: () => string,
  params: { notes: string },
  shouldCancel?: () => boolean,
  getOpenAiApiKey: () => string = () => '',
): Promise<CommitMessage> {
  const notes = normalizeUserCommitNotes(params?.notes);
  if (!notes) {
    throw new Error(nativeText(settings.language, 'autoCommit.describeChanges'));
  }

  const commitLanguage = settings.aiCommitMessageLanguage;
  const systemPrompt = [
    'You write git commit messages from user-supplied change notes only.',
    'Do not infer repository state, file names, diffs, implementation details, or unstated intent.',
    'Return strict JSON only: {"title": string, "description": string}.',
    'Title must be imperative, <=72 chars, and have no trailing period.',
    'Description may be empty. When present, keep it factual and concise.',
    buildCommitMessageLanguageInstruction(commitLanguage),
    buildCommitMessageStyleInstruction(settings.aiCommitMessageStyle, commitLanguage),
  ].join(' ');

  const userPrompt = ['User change notes:', notes, 'Return JSON only.'].join('\n');

  const raw = await runProviderText(providerClient, settings, systemPrompt, userPrompt, getGeminiApiKey, shouldCancel, CHAT_TIMEOUT_MS, getOpenAiApiKey);
  const parsed = parseJsonFromText(raw) || {};
  const titleRaw = safeString(parsed.title, '').trim();
  if (commitLanguage !== 'auto' && (!titleRaw || hasMismatchedCommitTitleLanguage(titleRaw, commitLanguage))) {
    throw new Error(nativeText(settings.language, 'autoCommit.generationFailed'));
  }
  if (!titleRaw) {
    return buildFallbackCommitMessageFromNotes(notes, settings.aiCommitMessageStyle);
  }

  return {
    title: clipCommitTitle(titleRaw),
    description: normalizeCommitDescription(parsed.description),
  };
}
