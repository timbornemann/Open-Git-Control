import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { cherryPickStep as s, cherryPickRecipe as recipe, cherryControl, cherryResolved } from './cherryPickConflictHelpers';
import { conflictControl as c, conflictStage, conflictContent, conflictDraft } from './conflictLessonHelpers';
import { graphRow, commitPanel, commitFile, historyViewer } from './historyLessonHelpers';
import { replayMenu } from './replayLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
import { fileControl } from './fileLessonHelpers';
export const TUTORIAL_CHERRY_PICK_CONFLICT: TutorialChapter = {
  id: 'cherry-pick-conflict',
  section: 'repo',
  title: lessonText('cherryPickConflict', 'cherryPickConflictTitle'),
  description: lessonText('cherryPickConflict', 'cherryPickConflictDescription'),
  question: lessonText('cherryPickConflict', 'cherryPickConflictQuestion'),
  keywords: tutorialKeywords(lessonText('cherryPickConflict', 'cherryPickConflictKeywords')),
  steps: [
    s('scope', lessonText('cherryPickConflict', 'scopeTitle'), lessonText('cherryPickConflict', 'scopeDescription'), '[data-tutorial="graph"]', {
      prepare: recipe(),
    }),
    s('destination', lessonText('cherryPickConflict', 'destinationTitle'), lessonText('cherryPickConflict', 'destinationDescription'), mergeHead(4), {
      prepare: recipe(),
    }),
    s('source', lessonText('cherryPickConflict', 'sourceTitle'), lessonText('cherryPickConflict', 'sourceDescription'), graphRow(5), { prepare: recipe() }),
    s('base', lessonText('cherryPickConflict', 'baseTitle'), lessonText('cherryPickConflict', 'baseDescription'), graphRow(3), { prepare: recipe() }),
    s('select', lessonText('cherryPickConflict', 'selectTitle'), lessonText('cherryPickConflict', 'selectDescription'), graphRow(5), {
      prepare: recipe(),
      completion: element(commitPanel(5)),
    }),
    s('message', lessonText('cherryPickConflict', 'messageTitle'), lessonText('cherryPickConflict', 'messageDescription'), '.commit-details-description', {
      prepare: recipe('source'),
    }),
    s('menu', lessonText('cherryPickConflict', 'menuTitle'), lessonText('cherryPickConflict', 'menuDescription'), graphRow(5), {
      prepare: recipe('source'),
      gesture: 'contextmenu',
      completion: element(replayMenu('cherry-pick')),
    }),
    s('choice', lessonText('cherryPickConflict', 'choiceTitle'), lessonText('cherryPickConflict', 'choiceDescription'), replayMenu('cherry-pick'), {
      prepare: recipe('menu'),
    }),
    s('apply', lessonText('cherryPickConflict', 'applyTitle'), lessonText('cherryPickConflict', 'applyDescription'), replayMenu('cherry-pick'), {
      prepare: recipe('menu'),
      action: 'cherry-pick-conflict',
      completion: element(c('editor')),
    }),
    s('stopped', lessonText('cherryPickConflict', 'stoppedTitle'), lessonText('cherryPickConflict', 'stoppedDescription'), c('editor'), {
      prepare: recipe('conflicted'),
    }),
    s('operation', lessonText('cherryPickConflict', 'operationTitle'), lessonText('cherryPickConflict', 'operationDescription'), cherryControl('actions'), {
      prepare: recipe('conflicted'),
    }),
    s('ours', lessonText('cherryPickConflict', 'oursTitle'), lessonText('cherryPickConflict', 'oursDescription'), c('ours'), { prepare: recipe('conflicted') }),
    s('theirs', lessonText('cherryPickConflict', 'theirsTitle'), lessonText('cherryPickConflict', 'theirsDescription'), c('theirs'), {
      prepare: recipe('conflicted'),
    }),
    s('markers', lessonText('cherryPickConflict', 'markersTitle'), lessonText('cherryPickConflict', 'markersDescription'), c('content'), {
      prepare: recipe('conflicted'),
    }),
    s('choose', lessonText('cherryPickConflict', 'chooseTitle'), lessonText('cherryPickConflict', 'chooseDescription'), c('take-theirs'), {
      prepare: recipe('conflicted'),
      completion: conflictDraft,
    }),
    s('draft', lessonText('cherryPickConflict', 'draftTitle'), lessonText('cherryPickConflict', 'draftDescription'), c('editor'), {
      prepare: recipe('chosen'),
    }),
    s('save-purpose', lessonText('cherryPickConflict', 'savePurposeTitle'), lessonText('cherryPickConflict', 'savePurposeDescription'), c('save'), {
      prepare: recipe('chosen'),
    }),
    s('save', lessonText('cherryPickConflict', 'saveTitle'), lessonText('cherryPickConflict', 'saveDescription'), c('save'), {
      prepare: recipe('chosen'),
      completion: {
        kind: 'all',
        conditions: [
          element(conflictStage('false')),
          element(c('section') + '[data-conflict-files="1"]'),
          { kind: 'working-tree', staged: [], unstaged: ['README.md'], content: [{ path: 'README.md', source: 'worktree', value: conflictContent }] },
        ],
      },
    }),
    s('saved', lessonText('cherryPickConflict', 'savedTitle'), lessonText('cherryPickConflict', 'savedDescription'), c('editor'), { prepare: recipe('saved') }),
    s('mark-purpose', lessonText('cherryPickConflict', 'markPurposeTitle'), lessonText('cherryPickConflict', 'markPurposeDescription'), c('mark'), {
      prepare: recipe('saved'),
    }),
    s('mark', lessonText('cherryPickConflict', 'markTitle'), lessonText('cherryPickConflict', 'markDescription'), c('mark'), {
      prepare: recipe('saved'),
      completion: cherryResolved,
    }),
    s('resolved', lessonText('cherryPickConflict', 'resolvedTitle'), lessonText('cherryPickConflict', 'resolvedDescription'), cherryControl('actions'), {
      prepare: recipe('resolved'),
    }),
    s('continue', lessonText('cherryPickConflict', 'continueTitle'), lessonText('cherryPickConflict', 'continueDescription'), cherryControl('continue'), {
      prepare: recipe('resolved'),
      completion: element(mergeHead(6)),
    }),
    s('parent', lessonText('cherryPickConflict', 'parentTitle'), lessonText('cherryPickConflict', 'parentDescription'), mergeHead(6), {
      prepare: recipe('continued'),
    }),
    s(
      'source-remains',
      lessonText('cherryPickConflict', 'sourceRemainsTitle'),
      lessonText('cherryPickConflict', 'sourceRemainsDescription'),
      graphRow(5) + ' .commit-refs',
      { prepare: recipe('continued') },
    ),
    s('select-result', lessonText('cherryPickConflict', 'selectResultTitle'), lessonText('cherryPickConflict', 'selectResultDescription'), graphRow(6), {
      prepare: recipe('continued'),
      completion: element(commitPanel(6)),
    }),
    s(
      'message-result',
      lessonText('cherryPickConflict', 'messageResultTitle'),
      lessonText('cherryPickConflict', 'messageResultDescription'),
      '.commit-details-description',
      { prepare: recipe('commit') },
    ),
    s(
      'open-diff',
      lessonText('cherryPickConflict', 'openDiffTitle'),
      lessonText('cherryPickConflict', 'openDiffDescription'),
      commitPanel(6) + ' ' + commitFile(),
      { prepare: recipe('commit'), completion: element(historyViewer(6)) },
    ),
    s('read-diff', lessonText('cherryPickConflict', 'readDiffTitle'), lessonText('cherryPickConflict', 'readDiffDescription'), '.file-viewer-diff', {
      prepare: recipe('diff'),
    }),
    s('close-diff', lessonText('cherryPickConflict', 'closeDiffTitle'), lessonText('cherryPickConflict', 'closeDiffDescription'), fileControl('close-file'), {
      prepare: recipe('diff'),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s('done', lessonText('cherryPickConflict', 'doneTitle'), lessonText('cherryPickConflict', 'doneDescription'), mergeHead(6), {
      prepare: recipe('continued'),
    }),
  ],
};
