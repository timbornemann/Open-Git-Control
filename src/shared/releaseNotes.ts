import { APP_LANGUAGES, type AppLanguage } from './languages';
import { nativeText } from './nativeTranslation';
import type { ReleaseCommitDto, ReleaseNotesGenerationParamsDto } from '../types/releaseNotes';

type CommitBucket = 'added' | 'changed' | 'fixed' | 'maintenance';

function classifyCommit(subject: string): CommitBucket {
  const normalized = (subject || '').toLowerCase();
  if (/^(feat|feature|add|new)\b/.test(normalized)) return 'added';
  if (/^(fix|bug|hotfix|patch)\b/.test(normalized)) return 'fixed';
  if (/^(docs|test|chore|build|ci|style)\b/.test(normalized)) return 'maintenance';
  return 'changed';
}

function formatHashReference(commit: ReleaseCommitDto): string {
  const url = typeof commit.htmlUrl === 'string' ? commit.htmlUrl.trim() : '';
  return /^https?:\/\/\S+$/i.test(url) ? `[${commit.shortHash}](${url})` : commit.shortHash;
}

/** One renderer-neutral formatter for manual notes, AI appendices and provider fallbacks. */
export function buildAlgorithmicChangeListMarkdown(commits: ReleaseCommitDto[], language: AppLanguage, includeHashes: boolean): string {
  const source = Array.isArray(commits) ? commits : [];
  if (source.length === 0) return '';
  const buckets = new Map<CommitBucket, ReleaseCommitDto[]>([
    ['added', []],
    ['changed', []],
    ['fixed', []],
    ['maintenance', []],
  ]);
  for (const commit of source) buckets.get(classifyCommit(commit.subject))?.push(commit);
  const lines = [nativeText(language, 'release.commitList')];
  for (const [bucket, items] of buckets) {
    if (!items.length) continue;
    lines.push('', `### ${nativeText(language, 'release.sections.' + bucket)}`);
    for (const commit of items) {
      lines.push(`- ${commit.subject}${includeHashes ? ` (${formatHashReference(commit)})` : ''}`);
      const description = commit.description?.replace(/\r\n?/g, '\n').trim();
      if (description) lines.push('', ...description.split('\n').map((line) => (line ? `  ${line}` : '')));
    }
  }
  return lines.join('\n').trim();
}

/** Pure local generation: release-type template plus the existing complete commit list. */
export function buildOfflineReleaseNotesMarkdown(params: ReleaseNotesGenerationParamsDto, includeHashes = true): string {
  const commits = Array.isArray(params.commits) ? params.commits : [];
  const introduction = commits.length
    ? nativeText(params.language, 'release.intro.' + params.versionBump)
    : nativeText(params.language, 'release.empty', { type: nativeText(params.language, 'release.type.' + params.versionBump) });
  return [
    `# ${params.releaseName}`,
    introduction,
    nativeText(params.language, 'release.tagLine', { tag: params.tagName }),
    buildAlgorithmicChangeListMarkdown(commits, params.language, includeHashes),
  ]
    .filter(Boolean)
    .join('\n\n');
}

const normalizePhrase = (phrase: string) =>
  phrase
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s-]+/g, ' ')
    .trim();

function releasePhrases(key: 'release.breakingHeadings' | 'release.noBreakingChangePhrases') {
  return new Set(APP_LANGUAGES.flatMap((language) => nativeText(language, key).split('|').map(normalizePhrase)));
}

const breakingHeadings = releasePhrases('release.breakingHeadings');
const emptyBreakingChanges = releasePhrases('release.noBreakingChangePhrases');

/** Omit empty/placeholder Breaking sections without touching real migration notes or code. */
export function stripEmptyBreakingChangesSections(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const headings: number[] = [];
  let fence = '';
  for (let i = 0; i < lines.length; i++) {
    const marker = lines[i].match(/^\s{0,3}(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1][0];
      else if (marker[1][0] === fence) fence = '';
    } else if (!fence && /^\s{0,3}#{1,6}\s+/.test(lines[i])) headings.push(i);
  }
  const removed = new Set<number>();
  for (let h = 0; h < headings.length; h++) {
    const start = headings[h];
    const title = lines[start]
      .replace(/^\s*#{1,6}\s+/, '')
      .replace(/[*_#:：]|\s+$/g, '')
      .trim();
    if (!breakingHeadings.has(normalizePhrase(title))) continue;
    const end = headings[h + 1] ?? lines.length;
    const empty = lines.slice(start + 1, end).every((line) => {
      const text = line
        .trim()
        .replace(/^[-*+]\s+|^\d+[.)]\s+/, '')
        .replace(/[*_`]/g, '')
        .replace(/[.!。！]$/, '')
        .trim();
      return !text || emptyBreakingChanges.has(normalizePhrase(text));
    });
    if (empty) for (let i = start; i < end; i++) removed.add(i);
  }
  return lines
    .filter((_, i) => !removed.has(i))
    .join('\n')
    .trim();
}
