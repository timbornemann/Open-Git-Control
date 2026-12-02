import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { rewordStep as s, rewordRecipe, rewordControl as c, rewordMenu, rewordDialog, rewordCancel, rewordConfirm } from './rewordLessonHelpers';
import { graphRow, commitPanel } from './historyLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
function protectedLesson(referenced: boolean): TutorialChapter {
  const guard = referenced ? 'referenced' : 'published',
    number = referenced ? 3 : 2;
  const recipe = (stage: Parameters<typeof rewordRecipe>[0] = 'start') => rewordRecipe(stage, { guard });
  return {
    id: referenced ? 'reword-referenced' : 'reword-protected',
    section: 'repo',
    title: referenced ? lessonText('rewordProtection', 'title') : lessonText('rewordProtection', 'titleMessageEditingProtectPublishedHistory'),
    description: referenced
      ? lessonText('rewordProtection', 'description')
      : lessonText('rewordProtection', 'descriptionInspectAnAlreadyPublishedCommitAndSafely'),
    question: referenced ? lessonText('rewordProtection', 'question') : lessonText('rewordProtection', 'questionWhyCanTieditApublished'),
    keywords: tutorialKeywords(lessonText('rewordProtection', 'keywords')),
    steps: [
      s(
        'scope',
        lessonText('rewordProtection', 'scopeTitle'),
        referenced ? lessonText('rewordProtection', 'scopeDescription') : lessonText('rewordProtection', 'scopeDescriptionOriginMainPointsToTheSecondCommit'),
        '[data-tutorial="graph"]',
        { prepare: recipe() },
      ),
      s(
        'reference',
        referenced ? lessonText('rewordProtection', 'referenceTitle') : lessonText('rewordProtection', 'referenceTitleTheTargetCommitIsAlreadyKnownOn'),
        referenced
          ? lessonText('rewordProtection', 'referenceDescription')
          : lessonText('rewordProtection', 'referenceDescriptionTheOriginMainLabelOnTheSecond'),
        graphRow(referenced ? 4 : 2) + ' .commit-refs',
        { prepare: recipe() },
      ),
      s(
        'select',
        lessonText('rewordProtection', 'selectTitle'),
        referenced
          ? lessonText('rewordProtection', 'selectDescription')
          : lessonText('rewordProtection', 'selectDescriptionSelectTheSecondCommitMarkedOriginMain'),
        graphRow(number),
        { prepare: recipe(), completion: element(commitPanel(number)) },
      ),
      s('details', lessonText('rewordProtection', 'detailsTitle'), lessonText('rewordProtection', 'detailsDescription'), '.commit-details-description', {
        prepare: recipe('selected'),
      }),
      s('menu', lessonText('rewordProtection', 'menuTitle'), lessonText('rewordProtection', 'menuDescription'), graphRow(number), {
        prepare: recipe('selected'),
        gesture: 'contextmenu',
        completion: element(rewordMenu),
      }),
      s('open', lessonText('rewordProtection', 'openTitle'), lessonText('rewordProtection', 'openDescription'), rewordMenu, {
        prepare: recipe('menu'),
        completion: element(c('block') + `[data-block-reason="${guard}"]`),
      }),
      s(
        'reason',
        lessonText('rewordProtection', 'reasonTitle'),
        referenced
          ? lessonText('rewordProtection', 'reasonDescription')
          : lessonText('rewordProtection', 'reasonDescriptionTheCommitIsAlreadyPublishedThisAction'),
        c('block'),
        { prepare: recipe('dialog') },
      ),
      s('target', lessonText('rewordProtection', 'targetTitle'), lessonText('rewordProtection', 'targetDescription'), c('commit'), {
        prepare: recipe('dialog'),
      }),
      s('title', lessonText('rewordProtection', 'titleTitle'), lessonText('rewordProtection', 'titleDescription'), c('title'), { prepare: recipe('dialog') }),
      s('description', lessonText('rewordProtection', 'descriptionTitle'), lessonText('rewordProtection', 'descriptionDescription'), c('description'), {
        prepare: recipe('dialog'),
      }),
      s('confirm', lessonText('rewordProtection', 'confirmTitle'), lessonText('rewordProtection', 'confirmDescription'), rewordConfirm, {
        prepare: recipe('dialog'),
      }),
      s('impact', lessonText('rewordProtection', 'impactTitle'), lessonText('rewordProtection', 'impactDescription'), c('impact'), {
        prepare: recipe('dialog'),
      }),
      s('cancel', lessonText('rewordProtection', 'cancelTitle'), lessonText('rewordProtection', 'cancelDescription'), rewordCancel, {
        prepare: recipe('dialog'),
        completion: { kind: 'all', conditions: [{ kind: 'absent', selector: rewordDialog }, element(mergeHead(4))] },
      }),
      s('unchanged-head', lessonText('rewordProtection', 'unchangedHeadTitle'), lessonText('rewordProtection', 'unchangedHeadDescription'), mergeHead(4), {
        prepare: recipe('cancelled'),
      }),
      s(
        'unchanged-ref',
        lessonText('rewordProtection', 'unchangedRefTitle'),
        referenced
          ? lessonText('rewordProtection', 'unchangedRefDescription')
          : lessonText('rewordProtection', 'unchangedRefDescriptionOriginMainAndV100still'),
        graphRow(referenced ? 4 : 2) + ' .commit-refs',
        { prepare: recipe('cancelled') },
      ),
      s('finish', lessonText('rewordProtection', 'finishTitle'), lessonText('rewordProtection', 'finishDescription'), '[data-tutorial="graph"]', {
        prepare: recipe('cancelled'),
      }),
    ],
  };
}
export const TUTORIAL_REWORD_PROTECTED = protectedLesson(false);
export const TUTORIAL_REWORD_REFERENCED = protectedLesson(true);
