import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialCompletion } from './types';
import { conflictStep as s, conflictControl as c, conflictOpen } from './conflictLessonHelpers';
import {
  conflictMultipleRecipe as seed,
  multipleContent as content,
  multipleEditor as editor,
  multiplePosition as position,
  multipleDraft as draft,
  multipleResolved,
} from './conflictMultipleHelpers';
import { mergeHead, mergeDialog, mergeCancel, mergeContext, element } from './mergeLessonHelpers';
import { graphRow, commitPanel, commitFile, historyViewer, blameLine, historyEntry, historyList } from './historyLessonHelpers';
import { fileControl, fileTab } from './fileLessonHelpers';
const partialSaved: TutorialCompletion = {
  kind: 'all',
  conditions: [
    element(editor('README.md', 1) + '[data-conflict-dirty="false"]'),
    { kind: 'working-tree', staged: [], content: [{ path: 'README.md', source: 'worktree', value: content('first-incoming') }] },
  ],
};
const readmeResolved: TutorialCompletion = {
  kind: 'all',
  conditions: [
    element(editor('LICENSE', 0)),
    element(c('section') + '[data-conflict-files="1"]'),
    { kind: 'working-tree', staged: ['README.md'], content: [{ path: 'README.md', source: 'index', value: content('mixed') }] },
  ],
};
export const TUTORIAL_CONFLICT_MULTIPLE: TutorialChapter = {
  id: 'conflicts-multiple',
  section: 'repo',
  title: lessonText('conflictMultiple', 'conflictsMultipleTitle'),
  description: lessonText('conflictMultiple', 'conflictsMultipleDescription'),
  question: lessonText('conflictMultiple', 'conflictsMultipleQuestion'),
  keywords: tutorialKeywords(lessonText('conflictMultiple', 'conflictsMultipleKeywords')),
  steps: [
    s('overview', lessonText('conflictMultiple', 'overviewTitle'), lessonText('conflictMultiple', 'overviewDescription'), '[data-tutorial="graph"]', {
      continue: false,
      prepare: seed(),
    }),
    s('counts', lessonText('conflictMultiple', 'countsTitle'), lessonText('conflictMultiple', 'countsDescription'), c('section'), { prepare: seed() }),
    s('open', lessonText('conflictMultiple', 'openTitle'), lessonText('conflictMultiple', 'openDescription'), conflictOpen, {
      prepare: seed(),
      completion: element(editor('README.md', 2)),
    }),
    s('position', lessonText('conflictMultiple', 'positionTitle'), lessonText('conflictMultiple', 'positionDescription'), c('position'), {
      prepare: seed('open'),
    }),
    s('next-block', lessonText('conflictMultiple', 'nextBlockTitle'), lessonText('conflictMultiple', 'nextBlockDescription'), c('next'), {
      prepare: seed('open'),
      completion: element(position(2)),
    }),
    s('closing', lessonText('conflictMultiple', 'closingTitle'), lessonText('conflictMultiple', 'closingDescription'), c('comparison'), {
      prepare: seed('second'),
    }),
    s('previous-block', lessonText('conflictMultiple', 'previousBlockTitle'), lessonText('conflictMultiple', 'previousBlockDescription'), c('previous'), {
      prepare: seed('second'),
      completion: element(position(1)),
    }),
    s('take-greeting', lessonText('conflictMultiple', 'takeGreetingTitle'), lessonText('conflictMultiple', 'takeGreetingDescription'), c('take-theirs'), {
      prepare: seed('first'),
      completion: draft('first-incoming'),
    }),
    s('partial', lessonText('conflictMultiple', 'partialTitle'), lessonText('conflictMultiple', 'partialDescription'), c('editor'), {
      prepare: seed('chosen'),
    }),
    s('request-switch', lessonText('conflictMultiple', 'requestSwitchTitle'), lessonText('conflictMultiple', 'requestSwitchDescription'), c('previous'), {
      prepare: seed('chosen'),
      completion: element(mergeDialog),
    }),
    s('switch-source', lessonText('conflictMultiple', 'switchSourceTitle'), lessonText('conflictMultiple', 'switchSourceDescription'), mergeContext(1), {
      prepare: seed('review'),
    }),
    s('switch-target', lessonText('conflictMultiple', 'switchTargetTitle'), lessonText('conflictMultiple', 'switchTargetDescription'), mergeContext(2), {
      prepare: seed('review'),
    }),
    s('cancel-switch', lessonText('conflictMultiple', 'cancelSwitchTitle'), lessonText('conflictMultiple', 'cancelSwitchDescription'), mergeCancel, {
      prepare: seed('review'),
      completion: { kind: 'absent', selector: '[data-dialog-action="confirm"]' },
    }),
    s('kept', lessonText('conflictMultiple', 'keptTitle'), lessonText('conflictMultiple', 'keptDescription'), c('content'), { prepare: seed('cancelled') }),
    s('save-partial', lessonText('conflictMultiple', 'savePartialTitle'), lessonText('conflictMultiple', 'savePartialDescription'), c('save'), {
      prepare: seed('cancelled'),
      completion: partialSaved,
    }),
    s('previous-file', lessonText('conflictMultiple', 'previousFileTitle'), lessonText('conflictMultiple', 'previousFileDescription'), c('previous'), {
      prepare: seed('saved'),
      completion: element(editor('LICENSE', 0)),
    }),
    s('no-markers', lessonText('conflictMultiple', 'noMarkersTitle'), lessonText('conflictMultiple', 'noMarkersDescription'), c('editor'), {
      prepare: seed('license'),
    }),
    s('next-file', lessonText('conflictMultiple', 'nextFileTitle'), lessonText('conflictMultiple', 'nextFileDescription'), c('next'), {
      prepare: seed('license'),
      completion: element(editor('README.md', 1)),
    }),
    s('restored-partial', lessonText('conflictMultiple', 'restoredPartialTitle'), lessonText('conflictMultiple', 'restoredPartialDescription'), c('content'), {
      prepare: seed('returned'),
    }),
    s('take-closing', lessonText('conflictMultiple', 'takeClosingTitle'), lessonText('conflictMultiple', 'takeClosingDescription'), c('take-ours'), {
      prepare: seed('returned'),
      completion: draft('mixed'),
    }),
    s('save-readme', lessonText('conflictMultiple', 'saveReadmeTitle'), lessonText('conflictMultiple', 'saveReadmeDescription'), c('save-resolved'), {
      prepare: seed('mixed'),
      completion: readmeResolved,
    }),
    s('remaining', lessonText('conflictMultiple', 'remainingTitle'), lessonText('conflictMultiple', 'remainingDescription'), c('editor'), {
      prepare: seed('readme-resolved'),
    }),
    s('keep-license', lessonText('conflictMultiple', 'keepLicenseTitle'), lessonText('conflictMultiple', 'keepLicenseDescription'), c('mark'), {
      prepare: seed('readme-resolved'),
      completion: multipleResolved,
    }),
    s('index', lessonText('conflictMultiple', 'indexTitle'), lessonText('conflictMultiple', 'indexDescription'), '[data-tutorial="staged-files"]', {
      prepare: seed('resolved'),
    }),
    s('continue', lessonText('conflictMultiple', 'continueTitle'), lessonText('conflictMultiple', 'continueDescription'), c('continue'), {
      prepare: seed('resolved'),
      completion: element(mergeHead(6)),
    }),
    s('select-commit', lessonText('conflictMultiple', 'selectCommitTitle'), lessonText('conflictMultiple', 'selectCommitDescription'), graphRow(6), {
      prepare: seed('continued'),
      completion: element(commitPanel(6)),
    }),
    s(
      'open-diff',
      lessonText('conflictMultiple', 'openDiffTitle'),
      lessonText('conflictMultiple', 'openDiffDescription'),
      commitPanel(6) + ' ' + commitFile(),
      { prepare: seed('commit'), completion: element(historyViewer(6)) },
    ),
    s('read-diff', lessonText('conflictMultiple', 'readDiffTitle'), lessonText('conflictMultiple', 'readDiffDescription'), historyViewer(6), {
      prepare: seed('diff'),
    }),
    s('text', lessonText('conflictMultiple', 'textTitle'), lessonText('conflictMultiple', 'textDescription'), fileTab('text'), {
      prepare: seed('diff'),
      completion: element(historyViewer(6) + '[data-tab="text"]'),
    }),
    s('contents', lessonText('conflictMultiple', 'contentsTitle'), lessonText('conflictMultiple', 'contentsDescription'), historyViewer(6), {
      prepare: seed('text'),
    }),
    s('blame', lessonText('conflictMultiple', 'blameTitle'), lessonText('conflictMultiple', 'blameDescription'), fileTab('blame'), {
      prepare: seed('text'),
      completion: element(blameLine(3, 5)),
    }),
    s('greeting-origin', lessonText('conflictMultiple', 'greetingOriginTitle'), lessonText('conflictMultiple', 'greetingOriginDescription'), blameLine(3, 5), {
      prepare: seed('blame'),
    }),
    s('closing-origin', lessonText('conflictMultiple', 'closingOriginTitle'), lessonText('conflictMultiple', 'closingOriginDescription'), blameLine(10, 4), {
      prepare: seed('blame'),
    }),
    s('file-history', lessonText('conflictMultiple', 'fileHistoryTitle'), lessonText('conflictMultiple', 'fileHistoryDescription'), fileTab('history'), {
      prepare: seed('blame'),
      completion: element(historyList(5, 4, 3, 2, 1)),
    }),
    s('source-history', lessonText('conflictMultiple', 'sourceHistoryTitle'), lessonText('conflictMultiple', 'sourceHistoryDescription'), historyEntry(5), {
      prepare: seed('history'),
    }),
    s('current-history', lessonText('conflictMultiple', 'currentHistoryTitle'), lessonText('conflictMultiple', 'currentHistoryDescription'), historyEntry(4), {
      prepare: seed('history'),
    }),
    s('close-file', lessonText('conflictMultiple', 'closeFileTitle'), lessonText('conflictMultiple', 'closeFileDescription'), fileControl('close-file'), {
      prepare: seed('history'),
      completion: { kind: 'absent', selector: historyViewer(6) },
    }),
    s('finish', lessonText('conflictMultiple', 'finishTitle'), lessonText('conflictMultiple', 'finishDescription'), '[data-tutorial="graph"]', {
      prepare: seed('continued'),
    }),
  ],
};
