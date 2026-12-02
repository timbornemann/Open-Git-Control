import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialCompletion } from './types';
import {
  conflictStep as s,
  conflictRecipe as seed,
  conflictControl as c,
  conflictOpen,
  conflictContent,
  conflictDraft,
  conflictResolved,
  conflictStage,
} from './conflictLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
import { graphRow, commitPanel, commitFile, historyViewer } from './historyLessonHelpers';
import { fileControl } from './fileLessonHelpers';
const opened = () => seed({ stage: 'open' });
const chosen = () => seed({ stage: 'chosen' });
const saved = () => seed({ stage: 'saved' });
const resolved = () => seed({ stage: 'resolved' });
const result = (options: { commit?: boolean; diff?: boolean } = {}) => seed({ stage: 'continued', ...options });
const savedOnly: TutorialCompletion = {
  kind: 'all',
  conditions: [
    element(conflictStage('false')),
    element(c('section') + '[data-conflict-files="1"]'),
    { kind: 'working-tree', staged: [], unstaged: ['README.md'], content: [{ path: 'README.md', source: 'worktree', value: conflictContent }] },
  ],
};
export const TUTORIAL_CONFLICTS: TutorialChapter = {
  id: 'conflicts',
  section: 'repo',
  title: lessonText('conflicts', 'conflictsTitle'),
  description: lessonText('conflicts', 'conflictsDescription'),
  question: lessonText('conflicts', 'conflictsQuestion'),
  keywords: tutorialKeywords(lessonText('conflicts', 'conflictsKeywords')),
  steps: [
    s('stash', lessonText('conflicts', 'stashTitle'), lessonText('conflicts', 'stashDescription'), '[data-tutorial="graph"]', {
      continue: false,
      prepare: seed(),
    }),
    s('target', lessonText('conflicts', 'targetTitle'), lessonText('conflicts', 'targetDescription'), mergeHead(4), { prepare: seed() }),
    s('source', lessonText('conflicts', 'sourceTitle'), lessonText('conflicts', 'sourceDescription'), graphRow(5), { prepare: seed() }),
    s('base', lessonText('conflicts', 'baseTitle'), lessonText('conflicts', 'baseDescription'), graphRow(3), { prepare: seed() }),
    s('summary', lessonText('conflicts', 'summaryTitle'), lessonText('conflicts', 'summaryDescription'), c('section'), { prepare: seed() }),
    s('open', lessonText('conflicts', 'openTitle'), lessonText('conflicts', 'openDescription'), conflictOpen, {
      prepare: seed(),
      completion: element(c('editor')),
    }),
    s('layout', lessonText('conflicts', 'layoutTitle'), lessonText('conflicts', 'layoutDescription'), c('editor'), { prepare: opened() }),
    s('ours', lessonText('conflicts', 'oursTitle'), lessonText('conflicts', 'oursDescription'), c('ours'), { prepare: opened() }),
    s('theirs', lessonText('conflicts', 'theirsTitle'), lessonText('conflicts', 'theirsDescription'), c('theirs'), { prepare: opened() }),
    s('markers', lessonText('conflicts', 'markersTitle'), lessonText('conflicts', 'markersDescription'), c('content'), { prepare: opened() }),
    s('guard', lessonText('conflicts', 'guardTitle'), lessonText('conflicts', 'guardDescription'), c('mark'), { prepare: opened() }),
    s('resolve', lessonText('conflicts', 'resolveTitle'), lessonText('conflicts', 'resolveDescription'), c('take-theirs'), {
      prepare: opened(),
      completion: conflictDraft,
    }),
    s('draft', lessonText('conflicts', 'draftTitle'), lessonText('conflicts', 'draftDescription'), c('content'), { prepare: chosen() }),
    s('save', lessonText('conflicts', 'saveTitle'), lessonText('conflicts', 'saveDescription'), c('save'), { prepare: chosen(), completion: savedOnly }),
    s('still-unresolved', lessonText('conflicts', 'stillUnresolvedTitle'), lessonText('conflicts', 'stillUnresolvedDescription'), c('editor'), {
      prepare: saved(),
    }),
    s('mark-resolved', lessonText('conflicts', 'markResolvedTitle'), lessonText('conflicts', 'markResolvedDescription'), c('mark'), {
      prepare: saved(),
      completion: conflictResolved,
    }),
    s('index', lessonText('conflicts', 'indexTitle'), lessonText('conflicts', 'indexDescription'), '[data-tutorial="staged-files"]', { prepare: resolved() }),
    s('operation', lessonText('conflicts', 'operationTitle'), lessonText('conflicts', 'operationDescription'), c('section'), { prepare: resolved() }),
    s('continue', lessonText('conflicts', 'continueTitle'), lessonText('conflicts', 'continueDescription'), c('continue'), {
      prepare: resolved(),
      completion: element(mergeHead(6)),
    }),
    s('parents', lessonText('conflicts', 'parentsTitle'), lessonText('conflicts', 'parentsDescription'), mergeHead(6), { prepare: result() }),
    s('select-commit', lessonText('conflicts', 'selectCommitTitle'), lessonText('conflicts', 'selectCommitDescription'), graphRow(6), {
      prepare: result(),
      completion: element(commitPanel(6)),
    }),
    s('comparison', lessonText('conflicts', 'comparisonTitle'), lessonText('conflicts', 'comparisonDescription'), commitPanel(6), {
      prepare: result({ commit: true }),
    }),
    s('open-diff', lessonText('conflicts', 'openDiffTitle'), lessonText('conflicts', 'openDiffDescription'), commitPanel(6) + ' ' + commitFile(), {
      prepare: result({ commit: true }),
      completion: element(historyViewer(6)),
    }),
    s('read-diff', lessonText('conflicts', 'readDiffTitle'), lessonText('conflicts', 'readDiffDescription'), historyViewer(6), {
      prepare: result({ diff: true }),
    }),
    s('close-diff', lessonText('conflicts', 'closeDiffTitle'), lessonText('conflicts', 'closeDiffDescription'), fileControl('close-file'), {
      prepare: result({ diff: true }),
      completion: { kind: 'absent', selector: historyViewer(6) },
    }),
    s('finish', lessonText('conflicts', 'finishTitle'), lessonText('conflicts', 'finishDescription'), '[data-tutorial="graph"]', { prepare: result() }),
  ],
};
