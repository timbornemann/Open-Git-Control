import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { recoveryStep as s, recoveryControl as c, recoveryList, recoveryNavigation, recoveryEntry } from './recoveryLessonHelpers';
import { messageRecoveryRecipe as recipe, messageRecoveryName as name, messageRecoverySuccess, missingBackupQuery } from './messageRecoveryLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
import { graphRow, commitPanel } from './historyLessonHelpers';
import { branchControl } from './branchLessonHelpers';
const sourceValue = (value: string, count: number) => ({
  kind: 'all' as const,
  conditions: [{ kind: 'value' as const, selector: c('source'), value: [value, value] as const }, element(recoveryList(count))],
});
export const TUTORIAL_RECOVERY_MESSAGE: TutorialChapter = {
  id: 'recovery-message',
  section: 'repo',
  title: lessonText('recoveryMessage', 'recoveryMessageTitle'),
  description: lessonText('recoveryMessage', 'recoveryMessageDescription'),
  question: lessonText('recoveryMessage', 'recoveryMessageQuestion'),
  keywords: tutorialKeywords(lessonText('recoveryMessage', 'recoveryMessageKeywords')),
  steps: [
    s('scope', lessonText('recoveryMessage', 'scopeTitle'), lessonText('recoveryMessage', 'scopeDescription'), '[data-tutorial="graph"]', {
      prepare: recipe(),
    }),
    s('head', lessonText('recoveryMessage', 'headTitle'), lessonText('recoveryMessage', 'headDescription'), mergeHead(6), { prepare: recipe() }),
    s('find', lessonText('recoveryMessage', 'findTitle'), lessonText('recoveryMessage', 'findDescription'), recoveryNavigation, {
      prepare: recipe(),
      completion: element(recoveryList(6)),
    }),
    s('source', lessonText('recoveryMessage', 'sourceTitle'), lessonText('recoveryMessage', 'sourceDescription'), c('source'), { prepare: recipe('center') }),
    s('history', lessonText('recoveryMessage', 'historyTitle'), lessonText('recoveryMessage', 'historyDescription'), c('source'), {
      prepare: recipe('center'),
      completion: sourceValue('history', 5),
    }),
    s('history-explained', lessonText('recoveryMessage', 'historyExplainedTitle'), lessonText('recoveryMessage', 'historyExplainedDescription'), c('list'), {
      prepare: recipe('history'),
    }),
    s('backup', lessonText('recoveryMessage', 'backupTitle'), lessonText('recoveryMessage', 'backupDescription'), c('source'), {
      prepare: recipe('history'),
      completion: sourceValue('backup', 1),
    }),
    s(
      'original-head',
      lessonText('recoveryMessage', 'originalHeadTitle'),
      lessonText('recoveryMessage', 'originalHeadDescription'),
      recoveryEntry(4, 'backup'),
      { prepare: recipe('backup') },
    ),
    s(
      'missing',
      lessonText('recoveryMessage', 'missingTitle'),
      lessonText('recoveryMessage', 'missingDescription', { query: missingBackupQuery }),
      c('search'),
      {
        prepare: recipe('backup'),
        completion: {
          kind: 'all',
          conditions: [{ kind: 'value', selector: c('search'), value: missingBackupQuery }, element(recoveryList(0))],
        },
      },
    ),
    s('show-all', lessonText('recoveryMessage', 'showAllTitle'), lessonText('recoveryMessage', 'showAllDescription'), c('show-all'), {
      prepare: recipe('empty'),
      completion: sourceValue('all', 6),
    }),
    s('all-again', lessonText('recoveryMessage', 'allAgainTitle'), lessonText('recoveryMessage', 'allAgainDescription'), c('list'), {
      prepare: recipe('center'),
    }),
    s('backup-again', lessonText('recoveryMessage', 'backupAgainTitle'), lessonText('recoveryMessage', 'backupAgainDescription'), c('source'), {
      prepare: recipe('center'),
      completion: sourceValue('backup', 1),
    }),
    s('details', lessonText('recoveryMessage', 'detailsTitle'), lessonText('recoveryMessage', 'detailsDescription'), c('git-details') + ' > summary', {
      prepare: recipe('backup'),
      gesture: 'enter',
      completion: element(c('git-details') + '[open]'),
    }),
    s('reference', lessonText('recoveryMessage', 'referenceTitle'), lessonText('recoveryMessage', 'referenceDescription'), c('reference'), {
      prepare: recipe('details'),
    }),
    s('hash', lessonText('recoveryMessage', 'hashTitle'), lessonText('recoveryMessage', 'hashDescription'), c('full-hash'), { prepare: recipe('details') }),
    s('action', lessonText('recoveryMessage', 'actionTitle'), lessonText('recoveryMessage', 'actionDescription'), c('git-action'), {
      prepare: recipe('details'),
    }),
    s(
      'close-details',
      lessonText('recoveryMessage', 'closeDetailsTitle'),
      lessonText('recoveryMessage', 'closeDetailsDescription'),
      c('git-details') + ' > summary',
      { prepare: recipe('details'), gesture: 'enter', completion: element(c('git-details') + ':not([open])') },
    ),
    s('branch-purpose', lessonText('recoveryMessage', 'branchPurposeTitle'), lessonText('recoveryMessage', 'branchPurposeDescription'), c('branch-purpose'), {
      prepare: recipe('backup'),
    }),
    s('name', lessonText('recoveryMessage', 'nameTitle'), lessonText('recoveryMessage', 'nameDescription'), c('branch-name'), {
      prepare: recipe('backup'),
      completion: { kind: 'value', selector: c('branch-name'), value: [name, name] },
    }),
    s('preview', lessonText('recoveryMessage', 'previewTitle'), lessonText('recoveryMessage', 'previewDescription'), c('branch-preview'), {
      prepare: recipe('named'),
    }),
    s('cancel', lessonText('recoveryMessage', 'cancelTitle'), lessonText('recoveryMessage', 'cancelDescription'), '[data-tutorial="close-recovery"]', {
      prepare: recipe('named'),
      completion: element(mergeHead(6)),
    }),
    s('cancelled', lessonText('recoveryMessage', 'cancelledTitle'), lessonText('recoveryMessage', 'cancelledDescription'), mergeHead(6), {
      prepare: recipe('cancelled'),
    }),
    s('find-again', lessonText('recoveryMessage', 'findAgainTitle'), lessonText('recoveryMessage', 'findAgainDescription'), recoveryNavigation, {
      prepare: recipe('cancelled'),
      completion: element(recoveryList(6)),
    }),
    s('backup-final', lessonText('recoveryMessage', 'backupFinalTitle'), lessonText('recoveryMessage', 'backupFinalDescription'), c('source'), {
      prepare: recipe('center'),
      completion: sourceValue('backup', 1),
    }),
    s('name-again', lessonText('recoveryMessage', 'nameAgainTitle'), lessonText('recoveryMessage', 'nameAgainDescription'), c('branch-name'), {
      prepare: recipe('backup'),
      completion: { kind: 'value', selector: c('branch-name'), value: [name, name] },
    }),
    s('restore', lessonText('recoveryMessage', 'restoreTitle'), lessonText('recoveryMessage', 'restoreDescription'), c('create-branch'), {
      prepare: recipe('named'),
      completion: { kind: 'text', selector: '.recovery-center__notice--success p', value: messageRecoverySuccess },
    }),
    s(
      'backup-retained',
      lessonText('recoveryMessage', 'backupRetainedTitle'),
      lessonText('recoveryMessage', 'backupRetainedDescription'),
      recoveryEntry(4, 'backup'),
      { prepare: recipe('created') },
    ),
    s('return', lessonText('recoveryMessage', 'returnTitle'), lessonText('recoveryMessage', 'returnDescription'), '[data-tutorial="close-recovery"]', {
      prepare: recipe('created'),
      completion: element(mergeHead(4)),
    }),
    s(
      'main-preserved',
      lessonText('recoveryMessage', 'mainPreservedTitle'),
      lessonText('recoveryMessage', 'mainPreservedDescription'),
      graphRow(6) + ' .commit-refs',
      { prepare: recipe('result') },
    ),
    s('inspector', lessonText('recoveryMessage', 'inspectorTitle'), lessonText('recoveryMessage', 'inspectorDescription'), branchControl('inspector-toggle'), {
      prepare: recipe('result'),
      completion: element(branchControl('inspector-toggle') + '[aria-expanded="true"]'),
    }),
    s('select-new', lessonText('recoveryMessage', 'selectNewTitle'), lessonText('recoveryMessage', 'selectNewDescription'), graphRow(5), {
      prepare: { ...recipe('result'), actions: [...recipe('result').actions!, { expand: branchControl('inspector-toggle') }] },
      completion: element(commitPanel(5)),
    }),
    s('new-message', lessonText('recoveryMessage', 'newMessageTitle'), lessonText('recoveryMessage', 'newMessageDescription'), '.commit-details-description', {
      prepare: recipe('new-commit'),
    }),
    s('select-old', lessonText('recoveryMessage', 'selectOldTitle'), lessonText('recoveryMessage', 'selectOldDescription'), graphRow(3), {
      prepare: recipe('new-commit'),
      completion: element(commitPanel(3)),
    }),
    s('old-message', lessonText('recoveryMessage', 'oldMessageTitle'), lessonText('recoveryMessage', 'oldMessageDescription'), '.commit-details-description', {
      prepare: recipe('old-commit'),
    }),
    s('finish', lessonText('recoveryMessage', 'finishTitle'), lessonText('recoveryMessage', 'finishDescription'), mergeHead(4), { prepare: recipe('result') }),
  ],
};
