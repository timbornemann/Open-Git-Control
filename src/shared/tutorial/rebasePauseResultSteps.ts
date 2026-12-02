import { lessonText } from './messages';
import type { TutorialStep } from './types';
import { rebaseStep as s } from './rebaseLessonHelpers';
import { rebasePauseRecipe as recipe, rebaseControl } from './rebasePauseLessonHelpers';
import { isConflictRebaseLesson, type RebasePauseKind } from './rebasePauseExamples';
import { graphRow, commitPanel, commitFile, historyViewer } from './historyLessonHelpers';
import { fileControl as c, fileTab } from './fileLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
export function rebasePauseResultSteps(kind: RebasePauseKind): TutorialStep[] {
  const conflict = isConflictRebaseLesson(kind),
    head = conflict ? 5 : 6,
    path = conflict ? 'README.md' : 'LICENSE';
  const before = conflict ? 'resolved' : kind === 'edit' ? 'amended' : 'staged';
  return [
    s(
      'pause-continue',
      lessonText('rebasePauseResultSteps', 'pauseContinueTitle'),
      conflict
        ? lessonText('rebasePauseResultSteps', 'pauseContinueDescriptionVariantConflict')
        : kind === 'edit'
          ? lessonText('rebasePauseResultSteps', 'pauseContinueDescriptionVariantOtherkindEdit')
          : lessonText('rebasePauseResultSteps', 'pauseContinueDescriptionVariantOtherOther'),
      rebaseControl('continue'),
      { prepare: recipe(kind, before), action: 'rebased', completion: element(mergeHead(head)) },
    ),
    s(
      'pause-result',
      lessonText('rebasePauseResultSteps', 'pauseResultTitle'),
      conflict
        ? lessonText('rebasePauseResultSteps', 'pauseResultDescriptionVariantConflict')
        : lessonText('rebasePauseResultSteps', 'pauseResultDescriptionVariantOther'),
      mergeHead(head),
      { prepare: recipe(kind, 'continued') },
    ),
    s(
      'pause-completed',
      lessonText('rebasePauseResultSteps', 'pauseCompletedTitle'),
      lessonText('rebasePauseResultSteps', 'pauseCompletedDescription'),
      '[data-tutorial="staging"]',
      { prepare: recipe(kind, 'continued') },
    ),
    s(
      'pause-result-refs',
      lessonText('rebasePauseResultSteps', 'pauseResultRefsTitle'),
      lessonText('rebasePauseResultSteps', 'pauseResultRefsDescription'),
      graphRow(2) + ' .commit-refs',
      { prepare: recipe(kind, 'continued') },
    ),
    s(
      'pause-select-result',
      lessonText('rebasePauseResultSteps', 'pauseSelectResultTitle'),
      conflict
        ? lessonText('rebasePauseResultSteps', 'pauseSelectResultDescriptionVariantConflict')
        : lessonText('rebasePauseResultSteps', 'pauseSelectResultDescriptionVariantOther'),
      graphRow(5),
      { prepare: recipe(kind, 'continued'), completion: element(commitPanel(5)) },
    ),
    s(
      'pause-result-message',
      lessonText('rebasePauseResultSteps', 'pauseResultMessageTitle'),
      conflict
        ? lessonText('rebasePauseResultSteps', 'pauseResultMessageDescriptionVariantConflict')
        : kind === 'edit'
          ? lessonText('rebasePauseResultSteps', 'pauseResultMessageDescriptionVariantOtherkindEdit')
          : lessonText('rebasePauseResultSteps', 'pauseResultMessageDescriptionVariantOtherOther'),
      '.commit-details-description',
      { prepare: recipe(kind, 'commit') },
    ),
    s(
      'pause-result-author',
      lessonText('rebasePauseResultSteps', 'pauseResultAuthorTitle'),
      conflict
        ? lessonText('rebasePauseResultSteps', 'pauseResultAuthorDescriptionVariantConflict')
        : lessonText('rebasePauseResultSteps', 'pauseResultAuthorDescriptionVariantOther'),
      graphRow(5) + ' .commit-author',
      { prepare: recipe(kind, 'commit') },
    ),
    s(
      'pause-result-file',
      lessonText('rebasePauseResultSteps', 'pauseResultFileTitle'),
      conflict
        ? lessonText('rebasePauseResultSteps', 'pauseResultFileDescriptionVariantConflict')
        : lessonText('rebasePauseResultSteps', 'pauseResultFileDescriptionVariantOther'),
      commitPanel(5) + ' ' + commitFile(path),
      { prepare: recipe(kind, 'commit'), completion: element(historyViewer(5, path)) },
    ),
    s(
      'pause-result-tab',
      lessonText('rebasePauseResultSteps', 'pauseResultTabTitle'),
      lessonText('rebasePauseResultSteps', 'pauseResultTabDescription'),
      fileTab('diff'),
      { prepare: recipe(kind, 'diff'), completion: element(historyViewer(5, path) + '[data-tab="diff"]') },
    ),
    s(
      'pause-result-diff',
      lessonText('rebasePauseResultSteps', 'pauseResultDiffTitle'),
      conflict
        ? lessonText('rebasePauseResultSteps', 'pauseResultDiffDescriptionVariantConflict')
        : lessonText('rebasePauseResultSteps', 'pauseResultDiffDescriptionVariantOther'),
      '.file-viewer-diff',
      { prepare: recipe(kind, 'diff') },
    ),
    s(
      'pause-close-result',
      lessonText('rebasePauseResultSteps', 'pauseCloseResultTitle'),
      lessonText('rebasePauseResultSteps', 'pauseCloseResultDescription'),
      c('close-file'),
      { prepare: recipe(kind, 'diff'), completion: { kind: 'absent', selector: '.file-viewer' } },
    ),
    s(
      'pause-complete',
      lessonText('rebasePauseResultSteps', 'pauseCompleteTitle'),
      lessonText('rebasePauseResultSteps', 'pauseCompleteDescription'),
      mergeHead(head),
      { prepare: recipe(kind, 'continued') },
    ),
  ];
}
