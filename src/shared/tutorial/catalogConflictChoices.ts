import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  conflictStep as s,
  conflictRecipe as seed,
  conflictControl as c,
  conflictOpen,
  conflictDraftFor,
  conflictResolvedFor,
  conflictStage,
} from './conflictLessonHelpers';
import { mergeHead, mergeConfirm, element } from './mergeLessonHelpers';
import { graphRow, commitPanel, commitFile, historyViewer } from './historyLessonHelpers';
import { fileControl } from './fileLessonHelpers';
const open = () => seed({ stage: 'open' });
const ours = () => seed({ stage: 'chosen', choice: 'ours' });
const both = () => seed({ stage: 'chosen', choice: 'both' });
const restored = (choice: 'ours' | 'both' | 'all-ours' | 'all-theirs', action: 'reload' | 'discard-draft' = 'discard-draft') =>
  seed({ stage: 'chosen', choice, restore: action });
const resolved = () => seed({ stage: 'resolved', choice: 'both', saveResolved: true });
const result = (options: { commit?: boolean; diff?: boolean } = {}) => seed({ stage: 'continued', choice: 'both', saveResolved: true, ...options });
const original = element(conflictStage('false') + '[data-conflict-blocks="1"]');
export const TUTORIAL_CONFLICT_CHOICES: TutorialChapter = {
  id: 'conflicts-choices',
  section: 'repo',
  title: lessonText('conflictChoices', 'conflictsChoicesTitle'),
  description: lessonText('conflictChoices', 'conflictsChoicesDescription'),
  question: lessonText('conflictChoices', 'conflictsChoicesQuestion'),
  keywords: tutorialKeywords(lessonText('conflictChoices', 'conflictsChoicesKeywords')),
  steps: [
    s('overview', lessonText('conflictChoices', 'overviewTitle'), lessonText('conflictChoices', 'overviewDescription'), '[data-tutorial="graph"]', {
      continue: false,
      prepare: seed(),
    }),
    s('open', lessonText('conflictChoices', 'openTitle'), lessonText('conflictChoices', 'openDescription'), conflictOpen, {
      prepare: seed(),
      completion: element(c('editor')),
    }),
    s('take-current', lessonText('conflictChoices', 'takeCurrentTitle'), lessonText('conflictChoices', 'takeCurrentDescription'), c('take-ours'), {
      prepare: open(),
      completion: conflictDraftFor('ours'),
    }),
    s('current-draft', lessonText('conflictChoices', 'currentDraftTitle'), lessonText('conflictChoices', 'currentDraftDescription'), c('content'), {
      prepare: ours(),
    }),
    s('discard-current', lessonText('conflictChoices', 'discardCurrentTitle'), lessonText('conflictChoices', 'discardCurrentDescription'), c('discard-draft'), {
      prepare: ours(),
      completion: original,
    }),
    s('restored', lessonText('conflictChoices', 'restoredTitle'), lessonText('conflictChoices', 'restoredDescription'), c('comparison'), {
      prepare: restored('ours'),
    }),
    s('take-both', lessonText('conflictChoices', 'takeBothTitle'), lessonText('conflictChoices', 'takeBothDescription'), c('take-both'), {
      prepare: restored('ours'),
      completion: conflictDraftFor('both'),
    }),
    s('both-draft', lessonText('conflictChoices', 'bothDraftTitle'), lessonText('conflictChoices', 'bothDraftDescription'), c('content'), { prepare: both() }),
    s('reload', lessonText('conflictChoices', 'reloadTitle'), lessonText('conflictChoices', 'reloadDescription'), c('reload'), {
      prepare: both(),
      completion: element(mergeConfirm),
    }),
    s('confirm-reload', lessonText('conflictChoices', 'confirmReloadTitle'), lessonText('conflictChoices', 'confirmReloadDescription'), mergeConfirm, {
      prepare: seed({ stage: 'chosen', choice: 'both', restore: 'request-reload' }),
      completion: original,
    }),
    s('reload-result', lessonText('conflictChoices', 'reloadResultTitle'), lessonText('conflictChoices', 'reloadResultDescription'), c('content'), {
      prepare: restored('both', 'reload'),
    }),
    s('all-current', lessonText('conflictChoices', 'allCurrentTitle'), lessonText('conflictChoices', 'allCurrentDescription'), c('all-ours'), {
      prepare: restored('both', 'reload'),
      completion: conflictDraftFor('all-ours'),
    }),
    s(
      'discard-all-current',
      lessonText('conflictChoices', 'discardAllCurrentTitle'),
      lessonText('conflictChoices', 'discardAllCurrentDescription'),
      c('discard-draft'),
      { prepare: seed({ stage: 'chosen', choice: 'all-ours' }), completion: original },
    ),
    s('all-incoming', lessonText('conflictChoices', 'allIncomingTitle'), lessonText('conflictChoices', 'allIncomingDescription'), c('all-theirs'), {
      prepare: restored('all-ours'),
      completion: conflictDraftFor('all-theirs'),
    }),
    s(
      'discard-all-incoming',
      lessonText('conflictChoices', 'discardAllIncomingTitle'),
      lessonText('conflictChoices', 'discardAllIncomingDescription'),
      c('discard-draft'),
      { prepare: seed({ stage: 'chosen', choice: 'all-theirs' }), completion: original },
    ),
    s('choose-both', lessonText('conflictChoices', 'chooseBothTitle'), lessonText('conflictChoices', 'chooseBothDescription'), c('take-both'), {
      prepare: restored('all-theirs'),
      completion: conflictDraftFor('both'),
    }),
    s('save-resolved', lessonText('conflictChoices', 'saveResolvedTitle'), lessonText('conflictChoices', 'saveResolvedDescription'), c('save-resolved'), {
      prepare: both(),
      completion: conflictResolvedFor('both'),
    }),
    s('staged', lessonText('conflictChoices', 'stagedTitle'), lessonText('conflictChoices', 'stagedDescription'), '[data-tutorial="staged-files"]', {
      prepare: resolved(),
    }),
    s('continue', lessonText('conflictChoices', 'continueTitle'), lessonText('conflictChoices', 'continueDescription'), c('continue'), {
      prepare: resolved(),
      completion: element(mergeHead(6)),
    }),
    s('select-commit', lessonText('conflictChoices', 'selectCommitTitle'), lessonText('conflictChoices', 'selectCommitDescription'), graphRow(6), {
      prepare: result(),
      completion: element(commitPanel(6)),
    }),
    s('open-diff', lessonText('conflictChoices', 'openDiffTitle'), lessonText('conflictChoices', 'openDiffDescription'), commitPanel(6) + ' ' + commitFile(), {
      prepare: result({ commit: true }),
      completion: element(historyViewer(6)),
    }),
    s('read-diff', lessonText('conflictChoices', 'readDiffTitle'), lessonText('conflictChoices', 'readDiffDescription'), historyViewer(6), {
      prepare: result({ diff: true }),
    }),
    s('close-diff', lessonText('conflictChoices', 'closeDiffTitle'), lessonText('conflictChoices', 'closeDiffDescription'), fileControl('close-file'), {
      prepare: result({ diff: true }),
      completion: { kind: 'absent', selector: historyViewer(6) },
    }),
    s('finish', lessonText('conflictChoices', 'finishTitle'), lessonText('conflictChoices', 'finishDescription'), '[data-tutorial="graph"]', {
      prepare: result(),
    }),
  ],
};
