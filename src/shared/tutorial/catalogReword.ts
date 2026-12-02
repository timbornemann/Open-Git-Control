import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { rewordStep as s, rewordRecipe as recipe, rewordControl as c, rewordMenu, rewordDialog, rewordCancel, rewordConfirm } from './rewordLessonHelpers';
import { REWORD_TITLE, REWORD_DESCRIPTION } from './rewordLessonExamples';
import { graphRow, commitPanel, commitFile, historyViewer } from './historyLessonHelpers';
import { fileControl } from './fileLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
const closed = { kind: 'absent' as const, selector: rewordDialog };
export const TUTORIAL_REWORD: TutorialChapter = {
  id: 'reword',
  section: 'repo',
  title: lessonText('reword', 'rewordTitle'),
  description: lessonText('reword', 'rewordDescription'),
  question: lessonText('reword', 'rewordQuestion'),
  keywords: tutorialKeywords(lessonText('reword', 'rewordKeywords')),
  steps: [
    s('scope', lessonText('reword', 'scopeTitle'), lessonText('reword', 'scopeDescription'), '[data-tutorial="graph"]', { prepare: recipe() }),
    s('head', lessonText('reword', 'headTitle'), lessonText('reword', 'headDescription'), mergeHead(4), { prepare: recipe() }),
    s('publication', lessonText('reword', 'publicationTitle'), lessonText('reword', 'publicationDescription'), graphRow(2) + ' .commit-refs', {
      prepare: recipe(),
    }),
    s('select', lessonText('reword', 'selectTitle'), lessonText('reword', 'selectDescription'), graphRow(3), {
      prepare: recipe(),
      completion: element(commitPanel(3)),
    }),
    s('original', lessonText('reword', 'originalTitle'), lessonText('reword', 'originalDescription'), '.commit-details-description', {
      prepare: recipe('selected'),
    }),
    s('menu', lessonText('reword', 'menuTitle'), lessonText('reword', 'menuDescription'), graphRow(3), {
      prepare: recipe('selected'),
      gesture: 'contextmenu',
      completion: element(rewordMenu),
    }),
    s('open', lessonText('reword', 'openTitle'), lessonText('reword', 'openDescription'), rewordMenu, {
      prepare: recipe('menu'),
      completion: element(c('title')),
    }),
    s('branch', lessonText('reword', 'branchTitle'), lessonText('reword', 'branchDescription'), c('branch'), { prepare: recipe('dialog') }),
    s('commit', lessonText('reword', 'commitTitle'), lessonText('reword', 'commitDescription'), c('commit'), { prepare: recipe('dialog') }),
    s('following-count', lessonText('reword', 'followingCountTitle'), lessonText('reword', 'followingCountDescription'), c('following'), {
      prepare: recipe('dialog'),
    }),
    s('impact', lessonText('reword', 'impactTitle'), lessonText('reword', 'impactDescription'), c('impact'), { prepare: recipe('dialog') }),
    s('unchanged', lessonText('reword', 'unchangedTitle'), lessonText('reword', 'unchangedDescription'), rewordConfirm, { prepare: recipe('dialog') }),
    s('title', lessonText('reword', 'titleTitle'), lessonText('reword', 'titleDescription'), c('title'), {
      prepare: recipe('dialog'),
      completion: { kind: 'value', selector: c('title'), value: REWORD_TITLE },
    }),
    s('description-purpose', lessonText('reword', 'descriptionPurposeTitle'), lessonText('reword', 'descriptionPurposeDescription'), c('description'), {
      prepare: recipe('dialog', { form: 1 }),
    }),
    s('description', lessonText('reword', 'descriptionTitle'), lessonText('reword', 'descriptionDescription'), c('description'), {
      prepare: recipe('dialog', { form: 1 }),
      completion: { kind: 'value', selector: c('description'), value: REWORD_DESCRIPTION },
    }),
    s('review-draft', lessonText('reword', 'reviewDraftTitle'), lessonText('reword', 'reviewDraftDescription'), rewordConfirm, {
      prepare: recipe('dialog', { form: 2 }),
    }),
    s('cancel', lessonText('reword', 'cancelTitle'), lessonText('reword', 'cancelDescription'), rewordCancel, {
      prepare: recipe('dialog', { form: 2 }),
      completion: { kind: 'all', conditions: [closed, element(mergeHead(4))] },
    }),
    s('cancelled', lessonText('reword', 'cancelledTitle'), lessonText('reword', 'cancelledDescription'), graphRow(3), { prepare: recipe('cancelled') }),
    s('reopen-menu', lessonText('reword', 'reopenMenuTitle'), lessonText('reword', 'reopenMenuDescription'), graphRow(3), {
      prepare: recipe('cancelled'),
      gesture: 'contextmenu',
      completion: element(rewordMenu),
    }),
    s('reopen', lessonText('reword', 'reopenTitle'), lessonText('reword', 'reopenDescription'), rewordMenu, {
      prepare: recipe('menu'),
      completion: element(c('title')),
    }),
    s('loaded', lessonText('reword', 'loadedTitle'), lessonText('reword', 'loadedDescription'), c('title'), { prepare: recipe('dialog') }),
    s('title-again', lessonText('reword', 'titleAgainTitle'), lessonText('reword', 'titleAgainDescription'), c('title'), {
      prepare: recipe('dialog'),
      completion: { kind: 'value', selector: c('title'), value: REWORD_TITLE },
    }),
    s('description-again', lessonText('reword', 'descriptionAgainTitle'), lessonText('reword', 'descriptionAgainDescription'), c('description'), {
      prepare: recipe('dialog', { form: 1 }),
      completion: { kind: 'value', selector: c('description'), value: REWORD_DESCRIPTION },
    }),
    s('review', lessonText('reword', 'reviewTitle'), lessonText('reword', 'reviewDescription'), c('context'), { prepare: recipe('dialog', { form: 2 }) }),
    s('apply', lessonText('reword', 'applyTitle'), lessonText('reword', 'applyDescription'), rewordConfirm, {
      prepare: recipe('dialog', { form: 2 }),
      completion: {
        kind: 'all',
        conditions: [element(mergeHead(6)), closed, { kind: 'text', selector: graphRow(5) + ' .commit-subject', value: REWORD_TITLE }],
      },
    }),
    s('chain', lessonText('reword', 'chainTitle'), lessonText('reword', 'chainDescription'), mergeHead(6), { prepare: recipe('result') }),
    s('refs', lessonText('reword', 'refsTitle'), lessonText('reword', 'refsDescription'), graphRow(2) + ' .commit-refs', { prepare: recipe('result') }),
    s('saved-description', lessonText('reword', 'savedDescriptionTitle'), lessonText('reword', 'savedDescriptionDescription'), '.commit-details-description', {
      prepare: recipe('commit'),
    }),
    s('files', lessonText('reword', 'filesTitle'), lessonText('reword', 'filesDescription'), commitPanel(5), { prepare: recipe('commit') }),
    s('open-file', lessonText('reword', 'openFileTitle'), lessonText('reword', 'openFileDescription'), commitPanel(5) + ' ' + commitFile(), {
      prepare: recipe('commit'),
      completion: element(historyViewer(5)),
    }),
    s('diff', lessonText('reword', 'diffTitle'), lessonText('reword', 'diffDescription'), historyViewer(5), { prepare: recipe('file') }),
    s('close-file', lessonText('reword', 'closeFileTitle'), lessonText('reword', 'closeFileDescription'), fileControl('close-file'), {
      prepare: recipe('file'),
      completion: { kind: 'absent', selector: historyViewer(5) },
    }),
    s('following', lessonText('reword', 'followingTitle'), lessonText('reword', 'followingDescription'), graphRow(6), {
      prepare: recipe('result'),
      completion: element(commitPanel(6)),
    }),
    s('following-message', lessonText('reword', 'followingMessageTitle'), lessonText('reword', 'followingMessageDescription'), '.commit-details-description', {
      prepare: recipe('following'),
    }),
    s('finish', lessonText('reword', 'finishTitle'), lessonText('reword', 'finishDescription'), mergeHead(6), { prepare: recipe('result') }),
  ],
};
