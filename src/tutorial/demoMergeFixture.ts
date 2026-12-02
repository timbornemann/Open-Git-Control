import { practiceText } from './practiceText';
import type { AppLanguage } from '@/shared/languages';
import { tutorialCatalogs } from '@/shared/localization/tutorialCatalogs';
import { REBASE_LICENSE_TITLE } from '@/shared/tutorial/rebaseLessonExamples';
import type { TutorialStep } from '@/shared/tutorial/types';
import { tutorialText } from '@/shared/tutorial/types';
import { practiceCommitHash } from '@/shared/tutorial/exampleGitIds';
import { mergeLicenseNote } from '@/shared/tutorial/mergeExamples';
import type { DemoRepository } from './demoRepository';
import { demoBlobText } from './demoBlob';
import { historyText } from './demoHistoryExamples';
import { mergeConflictText } from './demoMergeExamples';

type Fixture = NonNullable<NonNullable<TutorialStep['prepare']>['branches']>['fixture'];
/** A divergent ref owns a complete tree, not just a decorative graph row. */
export function prepareDemoMergeFixture(repo: DemoRepository, fixture: Fixture, language: AppLanguage) {
  if (!fixture) return;
  const base = repo.commits.find((entry) => entry.hash === practiceCommitHash(3));
  if (!base?.files) throw new Error(practiceText('missingCommonPracticeRevision', repo.language));
  const files = structuredClone(base.files);
  if (fixture === 'diverged-conflicts') {
    const target = repo.commits.find((entry) => entry.hash === practiceCommitHash(4));
    if (!target?.files) throw new Error(practiceText('missingCurrentPracticeRevision', repo.language));
    base.files['README.md'] = mergeConflictText('base', language);
    target.files['README.md'] = mergeConflictText('current', language);
    target.files.LICENSE = mergeConflictText('license-current', language);
    files['README.md'] = mergeConflictText('incoming', language);
    delete files.LICENSE;
  } else if (fixture === 'diverged-license') files.LICENSE = demoBlobText(files.LICENSE)! + tutorialText(mergeLicenseNote, language);
  else files['README.md'] = historyText('work', language);
  repo.commits.push({
    hash: practiceCommitHash(5),
    parent: base.hash,
    subject: fixture === 'diverged-license' ? tutorialText(REBASE_LICENSE_TITLE, language) : tutorialCatalogs[language].demoHistory.teamGreeting,
    body: tutorialCatalogs[language].demoHistory.independentChange,
    author: 'Sam Beispiel',
    email: 'sam@example.invalid',
    date: new Date(Date.parse(base.date) + 2 * 86_400_000).toISOString(),
    files,
  });
}
