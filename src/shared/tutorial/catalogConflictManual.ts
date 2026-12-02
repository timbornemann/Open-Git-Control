import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialCompletion } from './types';
import {
  conflictStep as s,
  conflictRecipe as seed,
  conflictControl as c,
  conflictOpen,
  conflictDraftFor,
  conflictResolvedFor,
  conflictStage,
} from './conflictLessonHelpers';
import { conflictManualContent } from './mergeExamples';
import { mergeHead, element } from './mergeLessonHelpers';
import { graphRow, commitPanel, commitFile, historyViewer } from './historyLessonHelpers';
import { fileControl } from './fileLessonHelpers';
const open = () => seed({ stage: 'open' });
const unfinished = () => seed({ stage: 'chosen', choice: 'incomplete' });
const original = () => seed({ stage: 'chosen', choice: 'incomplete', restored: 'discard-draft' });
const chosen = () => seed({ stage: 'chosen', choice: 'manual' });
const saved = () => seed({ stage: 'saved', choice: 'manual' });
const resolved = () => seed({ stage: 'resolved', choice: 'manual' });
const result = (options: { commit?: boolean; diff?: boolean } = {}) => seed({ stage: 'continued', choice: 'manual', ...options });
const savedOnly: TutorialCompletion = {
  kind: 'all',
  conditions: [
    element(conflictStage('false')),
    element(c('section') + '[data-conflict-files="1"]'),
    { kind: 'working-tree', staged: [], unstaged: ['README.md'], content: [{ path: 'README.md', source: 'worktree', value: conflictManualContent }] },
  ],
};
export const TUTORIAL_CONFLICT_MANUAL: TutorialChapter = {
  id: 'conflicts-manual',
  section: 'repo',
  title: lessonText('conflictManual', 'conflictsManualTitle'),
  description: lessonText('conflictManual', 'conflictsManualDescription'),
  question: lessonText('conflictManual', 'conflictsManualQuestion'),
  keywords: tutorialKeywords(lessonText('conflictManual', 'conflictsManualKeywords')),
  steps: [
    s('overview', lessonText('conflictManual', 'overviewTitle'), lessonText('conflictManual', 'overviewDescription'), '[data-tutorial="graph"]', {
      continue: false,
      prepare: seed(),
    }),
    s('open', lessonText('conflictManual', 'openTitle'), lessonText('conflictManual', 'openDescription'), conflictOpen, {
      prepare: seed(),
      completion: element(c('editor')),
    }),
    s('editor', lessonText('conflictManual', 'editorTitle'), lessonText('conflictManual', 'editorDescription'), c('content'), { prepare: open() }),
    s('incomplete', lessonText('conflictManual', 'incompleteTitle'), lessonText('conflictManual', 'incompleteDescription'), c('manual'), {
      prepare: open(),
      completion: conflictDraftFor('incomplete'),
    }),
    s('warning', lessonText('conflictManual', 'warningTitle'), lessonText('conflictManual', 'warningDescription'), '.conflict-editor-notice', {
      prepare: unfinished(),
    }),
    s('guard', lessonText('conflictManual', 'guardTitle'), lessonText('conflictManual', 'guardDescription'), c('mark'), { prepare: unfinished() }),
    s('discard', lessonText('conflictManual', 'discardTitle'), lessonText('conflictManual', 'discardDescription'), c('discard-draft'), {
      prepare: unfinished(),
      completion: element(conflictStage('false') + '[data-conflict-blocks="1"]'),
    }),
    s('write', lessonText('conflictManual', 'writeTitle'), lessonText('conflictManual', 'writeDescription'), c('manual'), {
      prepare: original(),
      completion: conflictDraftFor('manual'),
    }),
    s('check', lessonText('conflictManual', 'checkTitle'), lessonText('conflictManual', 'checkDescription'), c('content'), { prepare: chosen() }),
    s('save', lessonText('conflictManual', 'saveTitle'), lessonText('conflictManual', 'saveDescription'), c('save'), {
      prepare: chosen(),
      completion: savedOnly,
    }),
    s('saved', lessonText('conflictManual', 'savedTitle'), lessonText('conflictManual', 'savedDescription'), c('editor'), { prepare: saved() }),
    s('mark', lessonText('conflictManual', 'markTitle'), lessonText('conflictManual', 'markDescription'), c('mark'), {
      prepare: saved(),
      completion: conflictResolvedFor('manual'),
    }),
    s('continue', lessonText('conflictManual', 'continueTitle'), lessonText('conflictManual', 'continueDescription'), c('continue'), {
      prepare: resolved(),
      completion: element(mergeHead(6)),
    }),
    s('select-commit', lessonText('conflictManual', 'selectCommitTitle'), lessonText('conflictManual', 'selectCommitDescription'), graphRow(6), {
      prepare: result(),
      completion: element(commitPanel(6)),
    }),
    s('open-diff', lessonText('conflictManual', 'openDiffTitle'), lessonText('conflictManual', 'openDiffDescription'), commitPanel(6) + ' ' + commitFile(), {
      prepare: result({ commit: true }),
      completion: element(historyViewer(6)),
    }),
    s('read-diff', lessonText('conflictManual', 'readDiffTitle'), lessonText('conflictManual', 'readDiffDescription'), historyViewer(6), {
      prepare: result({ diff: true }),
    }),
    s('close-diff', lessonText('conflictManual', 'closeDiffTitle'), lessonText('conflictManual', 'closeDiffDescription'), fileControl('close-file'), {
      prepare: result({ diff: true }),
      completion: { kind: 'absent', selector: historyViewer(6) },
    }),
    s('finish', lessonText('conflictManual', 'finishTitle'), lessonText('conflictManual', 'finishDescription'), '[data-tutorial="graph"]', {
      prepare: result(),
    }),
  ],
};
