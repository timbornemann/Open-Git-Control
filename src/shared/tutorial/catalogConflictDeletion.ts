import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { conflictStep as s, conflictControl as c } from './conflictLessonHelpers';
import { conflictDeletionRecipe as seed, deletionResolved } from './conflictDeletionHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
import { graphRow, commitPanel, commitFile, historyViewer } from './historyLessonHelpers';
import { fileControl } from './fileLessonHelpers';
import { stagingRow } from './stagingLessonHelpers';
export const TUTORIAL_CONFLICT_DELETION: TutorialChapter = {
  id: 'conflicts-deletion',
  section: 'repo',
  title: lessonText('conflictDeletion', 'conflictsDeletionTitle'),
  description: lessonText('conflictDeletion', 'conflictsDeletionDescription'),
  question: lessonText('conflictDeletion', 'conflictsDeletionQuestion'),
  keywords: tutorialKeywords(lessonText('conflictDeletion', 'conflictsDeletionKeywords')),
  steps: [
    s('overview', lessonText('conflictDeletion', 'overviewTitle'), lessonText('conflictDeletion', 'overviewDescription'), c('editor'), {
      continue: false,
      prepare: seed(),
    }),
    s(
      'status',
      lessonText('conflictDeletion', 'statusTitle'),
      lessonText('conflictDeletion', 'statusDescription'),
      c('file') + '[data-conflict-path="LICENSE"]',
      { prepare: seed() },
    ),
    s('contents', lessonText('conflictDeletion', 'contentsTitle'), lessonText('conflictDeletion', 'contentsDescription'), c('content'), { prepare: seed() }),
    s('choices', lessonText('conflictDeletion', 'choicesTitle'), lessonText('conflictDeletion', 'choicesDescription'), c('editor'), { prepare: seed() }),
    s('delete', lessonText('conflictDeletion', 'deleteTitle'), lessonText('conflictDeletion', 'deleteDescription'), c('delete'), {
      prepare: seed(),
      completion: deletionResolved,
    }),
    s('index', lessonText('conflictDeletion', 'indexTitle'), lessonText('conflictDeletion', 'indexDescription'), stagingRow('staged', 'LICENSE'), {
      prepare: seed('deleted'),
    }),
    s(
      'open-staged',
      lessonText('conflictDeletion', 'openStagedTitle'),
      lessonText('conflictDeletion', 'openStagedDescription'),
      stagingRow('staged', 'LICENSE'),
      { prepare: seed('deleted'), completion: element(historyViewer('staged', 'LICENSE')) },
    ),
    s(
      'read-staged',
      lessonText('conflictDeletion', 'readStagedTitle'),
      lessonText('conflictDeletion', 'readStagedDescription'),
      historyViewer('staged', 'LICENSE'),
      { prepare: seed('deleted', { stagedDiff: true }) },
    ),
    s('close-staged', lessonText('conflictDeletion', 'closeStagedTitle'), lessonText('conflictDeletion', 'closeStagedDescription'), fileControl('close-file'), {
      prepare: seed('deleted', { stagedDiff: true }),
      completion: { kind: 'absent', selector: historyViewer('staged', 'LICENSE') },
    }),
    s('operation', lessonText('conflictDeletion', 'operationTitle'), lessonText('conflictDeletion', 'operationDescription'), c('section'), {
      prepare: seed('deleted'),
    }),
    s('continue', lessonText('conflictDeletion', 'continueTitle'), lessonText('conflictDeletion', 'continueDescription'), c('continue'), {
      prepare: seed('deleted'),
      completion: element(mergeHead(6)),
    }),
    s('parents', lessonText('conflictDeletion', 'parentsTitle'), lessonText('conflictDeletion', 'parentsDescription'), mergeHead(6), {
      prepare: seed('continued'),
    }),
    s('select-commit', lessonText('conflictDeletion', 'selectCommitTitle'), lessonText('conflictDeletion', 'selectCommitDescription'), graphRow(6), {
      prepare: seed('continued'),
      completion: element(commitPanel(6)),
    }),
    s('files', lessonText('conflictDeletion', 'filesTitle'), lessonText('conflictDeletion', 'filesDescription'), commitPanel(6), { prepare: seed('commit') }),
    s(
      'open-diff',
      lessonText('conflictDeletion', 'openDiffTitle'),
      lessonText('conflictDeletion', 'openDiffDescription'),
      commitPanel(6) + ' ' + commitFile('LICENSE'),
      { prepare: seed('commit'), completion: element(historyViewer(6, 'LICENSE')) },
    ),
    s('read-diff', lessonText('conflictDeletion', 'readDiffTitle'), lessonText('conflictDeletion', 'readDiffDescription'), historyViewer(6, 'LICENSE'), {
      prepare: seed('diff'),
    }),
    s('close-file', lessonText('conflictDeletion', 'closeFileTitle'), lessonText('conflictDeletion', 'closeFileDescription'), fileControl('close-file'), {
      prepare: seed('diff'),
      completion: { kind: 'absent', selector: historyViewer(6, 'LICENSE') },
    }),
    s('open-tree', lessonText('conflictDeletion', 'openTreeTitle'), lessonText('conflictDeletion', 'openTreeDescription'), fileControl('open-files'), {
      prepare: seed('continued'),
      completion: element(fileControl('open-files') + '[aria-pressed="true"]'),
    }),
    s('absence', lessonText('conflictDeletion', 'absenceTitle'), lessonText('conflictDeletion', 'absenceDescription'), fileControl('open-files'), {
      prepare: seed('continued', { tree: true }),
    }),
    s('finish', lessonText('conflictDeletion', 'finishTitle'), lessonText('conflictDeletion', 'finishDescription'), '[data-tutorial="graph"]', {
      prepare: seed('continued'),
    }),
  ],
};
