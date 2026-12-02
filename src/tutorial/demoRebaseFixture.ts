import { practiceText } from './practiceText';
import type { AppLanguage } from '@/shared/languages';
import { tutorialCatalogs } from '@/shared/localization/tutorialCatalogs';
import { REBASE_LICENSE_TITLE } from '@/shared/tutorial/rebaseLessonExamples';
import type { DemoRepository } from './demoRepository';
import { practiceCommitHash as hash } from '@/shared/tutorial/exampleGitIds';
import { tutorialText } from '@/shared/tutorial/types';
import { mergeLicenseNote } from '@/shared/tutorial/mergeExamples';
import { demoBlobText } from './demoBlob';
/** Two linear, independent patches make reordering observable without a conflict. */
export function prepareDemoRebaseFixture(repo: DemoRepository, language: AppLanguage) {
  const base = repo.commits.find((commit) => commit.hash === hash(2)),
    note = repo.commits.find((commit) => commit.hash === hash(3)),
    greeting = repo.commits.find((commit) => commit.hash === hash(4));
  if (!base?.files || !note || !greeting?.files) throw new Error(practiceText('missingIndependentPracticeRebaseTrees', repo.language));
  note.files = structuredClone(base.files);
  note.files.LICENSE = demoBlobText(base.files.LICENSE)! + tutorialText(mergeLicenseNote, language);
  note.subject = tutorialText(REBASE_LICENSE_TITLE, language);
  note.body = tutorialCatalogs[language].demoHistory.addLicenseNote;
  note.author = 'Sam Beispiel';
  note.email = 'sam@example.invalid';
  greeting.files.LICENSE = structuredClone(note.files.LICENSE);
}
