import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  scopeStep as s,
  scopeRecipe as seed,
  stagingControl as c,
  stagingRow as row,
  dialog,
  confirmDialog,
  cancelDialog,
  readmeHead,
  readmeIndex,
  readmeLater,
  newScopeFiles as fresh,
  tree,
  element,
} from './stagingLessonHelpers';
const discard = `${row('unstaged', 'README.md')} ${c('discard-file')}`;
const section = c('discard-modified-section');
const filteredSection = `${c('staging')}:not(:has([aria-label="package.json"])) ${section}`;
const stagedCopy = { staged: ['README.md'], edits: [{ path: 'README.md', content: readmeLater }] };
const unchanged = tree(['src/app.ts'], ['package.json'], fresh, { content: [{ path: 'README.md', source: 'worktree', value: readmeHead }] });
export const TUTORIAL_STAGING_DISCARD: TutorialChapter = {
  id: 'staging-discard',
  section: 'repo',
  title: lessonText('stagingDiscard', 'stagingDiscardTitle'),
  description: lessonText('stagingDiscard', 'stagingDiscardDescription'),
  question: lessonText('stagingDiscard', 'stagingDiscardQuestion'),
  keywords: tutorialKeywords(lessonText('stagingDiscard', 'stagingDiscardKeywords')),
  steps: [
    s('overview', lessonText('stagingDiscard', 'overviewTitle'), lessonText('stagingDiscard', 'overviewDescription'), undefined, { continue: false }),
    s('button', lessonText('stagingDiscard', 'buttonTitle'), lessonText('stagingDiscard', 'buttonDescription'), discard),
    s('open-confirm', lessonText('stagingDiscard', 'openConfirmTitle'), lessonText('stagingDiscard', 'openConfirmDescription'), discard, {
      completion: element(dialog),
    }),
    s('scope', lessonText('stagingDiscard', 'scopeTitle'), lessonText('stagingDiscard', 'scopeDescription'), dialog, { prepare: seed({ submit: discard }) }),
    s('cancel', lessonText('stagingDiscard', 'cancelTitle'), lessonText('stagingDiscard', 'cancelDescription'), cancelDialog, {
      prepare: seed({ submit: discard }),
      completion: { kind: 'absent', selector: dialog },
    }),
    s('cancelled', lessonText('stagingDiscard', 'cancelledTitle'), lessonText('stagingDiscard', 'cancelledDescription'), row('unstaged', 'README.md')),
    s('reopen', lessonText('stagingDiscard', 'reopenTitle'), lessonText('stagingDiscard', 'reopenDescription'), discard, { completion: element(dialog) }),
    s('confirm-discard', lessonText('stagingDiscard', 'confirmDiscardTitle'), lessonText('stagingDiscard', 'confirmDiscardDescription'), confirmDialog, {
      prepare: seed({ submit: discard }),
      completion: unchanged,
    }),
    s('result', lessonText('stagingDiscard', 'resultTitle'), lessonText('stagingDiscard', 'resultDescription'), c('unstaged-files'), {
      prepare: seed({ restored: ['README.md'] }),
    }),
    s('staged-case', lessonText('stagingDiscard', 'stagedCaseTitle'), lessonText('stagingDiscard', 'stagedCaseDescription'), row('unstaged', 'README.md'), {
      continue: false,
      prepare: seed(stagedCopy),
    }),
    s('open-staged', lessonText('stagingDiscard', 'openStagedTitle'), lessonText('stagingDiscard', 'openStagedDescription'), discard, {
      prepare: seed(stagedCopy),
      completion: element(dialog),
    }),
    s('index-message', lessonText('stagingDiscard', 'indexMessageTitle'), lessonText('stagingDiscard', 'indexMessageDescription'), dialog, {
      prepare: seed({ ...stagedCopy, submit: discard }),
    }),
    s('confirm-index', lessonText('stagingDiscard', 'confirmIndexTitle'), lessonText('stagingDiscard', 'confirmIndexDescription'), confirmDialog, {
      prepare: seed({ ...stagedCopy, submit: discard }),
      completion: tree(['src/app.ts', 'README.md'], ['package.json'], fresh, {
        content: [
          { path: 'README.md', source: 'worktree', value: readmeIndex },
          { path: 'README.md', source: 'index', value: readmeIndex },
          { path: 'README.md', source: 'head', value: readmeHead },
        ],
      }),
    }),
    s('index-result', lessonText('stagingDiscard', 'indexResultTitle'), lessonText('stagingDiscard', 'indexResultDescription'), row('staged', 'README.md'), {
      prepare: seed({ ...stagedCopy, restored: ['README.md'] }),
    }),
    s('filtered', lessonText('stagingDiscard', 'filteredTitle'), lessonText('stagingDiscard', 'filteredDescription'), section, {
      continue: false,
      prepare: seed({}, 'README'),
    }),
    s('open-filtered', lessonText('stagingDiscard', 'openFilteredTitle'), lessonText('stagingDiscard', 'openFilteredDescription'), section, {
      prepare: seed({}, 'README'),
      completion: element(dialog),
    }),
    s('confirm-filtered', lessonText('stagingDiscard', 'confirmFilteredTitle'), lessonText('stagingDiscard', 'confirmFilteredDescription'), confirmDialog, {
      prepare: seed({ submit: filteredSection }, 'README'),
      completion: unchanged,
    }),
    s('all', lessonText('stagingDiscard', 'allTitle'), lessonText('stagingDiscard', 'allDescription'), section, { continue: false, prepare: seed() }),
    s('open-all', lessonText('stagingDiscard', 'openAllTitle'), lessonText('stagingDiscard', 'openAllDescription'), section, { completion: element(dialog) }),
    s('confirm-all', lessonText('stagingDiscard', 'confirmAllTitle'), lessonText('stagingDiscard', 'confirmAllDescription'), confirmDialog, {
      prepare: seed({ submit: section }),
      completion: tree(['src/app.ts'], [], fresh, { content: [{ path: 'README.md', source: 'worktree', value: readmeHead }] }),
    }),
    s('finish', lessonText('stagingDiscard', 'finishTitle'), lessonText('stagingDiscard', 'finishDescription'), undefined, {
      prepare: seed({ restored: ['.'] }),
    }),
  ],
};
