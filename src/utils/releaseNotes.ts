import { utilsCatalogs } from '@/shared/localization/utilsCatalogs';
import { nativeCatalogs } from '@/shared/localization/nativeCatalogs';
import type { AppLanguage } from '@/shared/languages';
import type { ReleaseCommitDto, ReleaseNotesOptions } from '@/types/releaseNotes';

export { buildAlgorithmicChangeListMarkdown, buildOfflineReleaseNotesMarkdown, stripEmptyBreakingChangesSections } from '@/shared/releaseNotes';

// Repository history can contain merge subjects created under any installed language.
const mergeSubjects = Object.values(nativeCatalogs).map(({ gitHistoryEntries }) => {
  const parts = gitHistoryEntries.mergeBranch.split(/\{(?:source|target)\}/);
  return new RegExp('^' + parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\S+') + '$', 'u');
});

export function isLikelyMergeCommit(subject: string): boolean {
  const text = (subject || '').trim();
  return /^merge\b/i.test(text) || mergeSubjects.some((pattern) => pattern.test(text));
}

export function filterCommitsForReleaseNotes(commits: ReleaseCommitDto[], options: ReleaseNotesOptions): ReleaseCommitDto[] {
  const source = Array.isArray(commits) ? commits : [];
  if (!options.omitMergeCommits) return source;
  const filtered = source.filter((commit) => !isLikelyMergeCommit(commit.subject));
  return filtered.length > 0 ? filtered : source;
}

export function buildReleaseNotesPromptHints(options: ReleaseNotesOptions, language: AppLanguage): string[] {
  const copy = utilsCatalogs[language].releaseHints;
  const hints: string[] = [];

  if (options.preferGroupedSections) {
    hints.push(copy.grouped);
  }

  if (options.includeTechnicalDetails) {
    hints.push(copy.technical);
  } else {
    hints.push(copy.highLevel);
  }

  if (options.includeBreakingChangesSection) {
    hints.push(copy.explicitBreaking);
  } else {
    hints.push(copy.knownBreaking);
  }

  return hints;
}
