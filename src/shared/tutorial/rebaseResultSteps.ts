import { lessonText } from './messages';
import type { TutorialStep, TutorialText } from './types';
import { rebaseStep as s, rebaseRecipe as recipe } from './rebaseLessonHelpers';
import { rebaseResultNumber, type RebaseLessonMode } from './rebaseLessonExamples';
import { graphRow, commitPanel, commitFile, historyViewer } from './historyLessonHelpers';
import { fileControl, fileTab } from './fileLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
const headText: Record<RebaseLessonMode, TutorialText> = {
  review: lessonText('rebaseResultSteps', 'review'),
  reword: lessonText('rebaseResultSteps', 'reword'),
  squash: lessonText('rebaseResultSteps', 'squash'),
  fixup: lessonText('rebaseResultSteps', 'fixup'),
  drop: lessonText('rebaseResultSteps', 'drop'),
  reorder: lessonText('rebaseResultSteps', 'reorder'),
};
const bodyText: Record<RebaseLessonMode, TutorialText> = {
  review: lessonText('rebaseResultSteps', 'reviewTheFourthCommitSdescriptionIsThe'),
  reword: lessonText('rebaseResultSteps', 'rewordTheThirdCommitSoriginalDescriptionIs'),
  squash: lessonText('rebaseResultSteps', 'squashTheDescriptionContainsTheThirdCommitS'),
  fixup: lessonText('rebaseResultSteps', 'fixupOnlyTheThirdCommitSoriginalDescription'),
  drop: lessonText('rebaseResultSteps', 'dropTheDescriptionStillBelongsToTheThird'),
  reorder: lessonText('rebaseResultSteps', 'reorderThisDescriptionBelongsToSamSlicense'),
};
export function rebaseResultSteps(mode: RebaseLessonMode): TutorialStep[] {
  const head = rebaseResultNumber(mode),
    selected = mode === 'reword' ? 5 : head,
    path = mode === 'reorder' ? 'LICENSE' : 'README.md';
  const steps: TutorialStep[] = [
    s('result-head', lessonText('rebaseResultSteps', 'resultHeadTitle'), headText[mode], mergeHead(head), { prepare: recipe(mode, 'result') }),
    s(
      'result-chain',
      lessonText('rebaseResultSteps', 'resultChainTitle'),
      ['squash', 'fixup', 'drop'].includes(mode)
        ? lessonText('rebaseResultSteps', 'resultChainDescriptionVariantSquashFixupDropIncludesMode')
        : lessonText('rebaseResultSteps', 'resultChainDescriptionVariantOther'),
      '[data-tutorial="graph"]',
      { prepare: recipe(mode, 'result') },
    ),
    s(
      'result-refs',
      lessonText('rebaseResultSteps', 'resultRefsTitle'),
      lessonText('rebaseResultSteps', 'resultRefsDescription'),
      graphRow(2) + ' .commit-refs',
      { prepare: recipe(mode, 'result') },
    ),
    s(
      'result-select',
      lessonText('rebaseResultSteps', 'resultSelectTitle'),
      mode === 'reword'
        ? lessonText('rebaseResultSteps', 'resultSelectDescriptionVariantModeReword')
        : lessonText('rebaseResultSteps', 'resultSelectDescriptionVariantOther'),
      graphRow(selected),
      { prepare: recipe(mode, 'result'), completion: element(commitPanel(selected)) },
    ),
    s(
      'result-title',
      lessonText('rebaseResultSteps', 'resultTitleTitle'),
      mode === 'reword'
        ? lessonText('rebaseResultSteps', 'resultTitleDescriptionVariantModeReword')
        : lessonText('rebaseResultSteps', 'resultTitleDescriptionVariantOther'),
      graphRow(selected) + ' .commit-subject',
      { prepare: recipe(mode, 'commit') },
    ),
    s('result-description', lessonText('rebaseResultSteps', 'resultDescriptionTitle'), bodyText[mode], '.commit-details-description', {
      prepare: recipe(mode, 'commit'),
    }),
    s(
      'result-author',
      lessonText('rebaseResultSteps', 'resultAuthorTitle'),
      mode === 'reorder'
        ? lessonText('rebaseResultSteps', 'resultAuthorDescriptionVariantModeReorder')
        : lessonText('rebaseResultSteps', 'resultAuthorDescriptionVariantOther'),
      graphRow(selected) + ' .commit-author',
      { prepare: recipe(mode, 'commit') },
    ),
    s(
      'result-file',
      lessonText('rebaseResultSteps', 'resultFileTitle'),
      mode === 'reorder'
        ? lessonText('rebaseResultSteps', 'resultFileDescriptionVariantModeReorder')
        : lessonText('rebaseResultSteps', 'resultFileDescriptionVariantOther'),
      commitPanel(selected) + ' ' + commitFile(path),
      { prepare: recipe(mode, 'commit'), completion: element(historyViewer(selected, path)) },
    ),
    s('result-tab', lessonText('rebaseResultSteps', 'resultTabTitle'), lessonText('rebaseResultSteps', 'resultTabDescription'), fileTab('diff'), {
      prepare: recipe(mode, 'result-diff'),
      completion: element(historyViewer(selected, path) + '[data-tab="diff"]'),
    }),
    s(
      'result-diff',
      lessonText('rebaseResultSteps', 'resultDiffTitle'),
      mode === 'reorder'
        ? lessonText('rebaseResultSteps', 'resultDiffDescriptionVariantModeReorder')
        : mode === 'review'
          ? lessonText('rebaseResultSteps', 'resultDiffDescriptionVariantOthermodeReview')
          : ['squash', 'fixup'].includes(mode)
            ? lessonText('rebaseResultSteps', 'resultDiffDescriptionVariantOtherOthersquashFixupIncludesMode')
            : lessonText('rebaseResultSteps', 'resultDiffDescriptionVariantOtherOtherOther'),
      '.file-viewer-diff',
      { prepare: recipe(mode, 'result-diff') },
    ),
    s(
      'close-result',
      lessonText('rebaseResultSteps', 'closeResultTitle'),
      lessonText('rebaseResultSteps', 'closeResultDescription'),
      fileControl('close-file'),
      { prepare: recipe(mode, 'result-diff'), completion: { kind: 'absent', selector: '.file-viewer' } },
    ),
  ];
  if (mode === 'reword' || mode === 'reorder') {
    const following = mode === 'reword' ? 6 : 5;
    steps.push(
      s(
        'following',
        lessonText('rebaseResultSteps', 'followingTitle'),
        mode === 'reword'
          ? lessonText('rebaseResultSteps', 'followingDescriptionVariantModeReword')
          : lessonText('rebaseResultSteps', 'followingDescriptionVariantOther'),
        graphRow(following),
        { prepare: recipe(mode, 'result'), completion: element(commitPanel(following)) },
      ),
      s(
        'following-description',
        lessonText('rebaseResultSteps', 'followingDescriptionTitle'),
        lessonText('rebaseResultSteps', 'followingDescriptionDescription'),
        '.commit-details-description',
        { prepare: recipe(mode, 'following') },
      ),
    );
  }
  steps.push(
    s('complete', lessonText('rebaseResultSteps', 'completeTitle'), lessonText('rebaseResultSteps', 'completeDescription'), mergeHead(head), {
      prepare: recipe(mode, 'result'),
    }),
  );
  return steps;
}
