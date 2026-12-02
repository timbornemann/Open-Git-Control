import { lessonText } from './messages';
import type { TutorialStep } from './types';
import { rebaseStep as s } from './rebaseLessonHelpers';
import { rebasePauseRecipe as recipe } from './rebasePauseLessonHelpers';
import { REBASE_EDIT_MESSAGE, REBASE_EDIT_DESCRIPTION, rebaseOriginalMain } from './rebasePauseExamples';
import { REBASE_LICENSE_TITLE } from './rebaseLessonExamples';
import { mergeField as field, mergeHead } from './mergeLessonHelpers';
export function rebaseEditAmendSteps(): TutorialStep[] {
  const seed = (form = 0) => recipe('edit', 'amend', form);
  return [
    s('edit-amend', lessonText('rebaseEditAmendSteps', 'editAmendTitle'), lessonText('rebaseEditAmendSteps', 'editAmendDescription'), field('amend'), {
      prepare: recipe('edit', 'staged'),
      completion: {
        kind: 'all',
        conditions: [
          { kind: 'value', selector: field('amend') + ' input', value: ['true', 'true'] },
          {
            kind: 'value',
            selector: field('message'),
            value: REBASE_LICENSE_TITLE.map((value) => value.replace(/^docs: /, '')) as unknown as readonly [string, string],
          },
        ],
      },
    }),
    s('edit-type', lessonText('rebaseEditAmendSteps', 'editTypeTitle'), lessonText('rebaseEditAmendSteps', 'editTypeDescription'), field('type'), {
      prepare: seed(),
    }),
    s('edit-prefix', lessonText('rebaseEditAmendSteps', 'editPrefixTitle'), lessonText('rebaseEditAmendSteps', 'editPrefixDescription'), field('prefix'), {
      prepare: seed(),
      completion: { kind: 'value', selector: field('prefix'), value: ['lernen', 'lernen'] },
    }),
    s('edit-message', lessonText('rebaseEditAmendSteps', 'editMessageTitle'), lessonText('rebaseEditAmendSteps', 'editMessageDescription'), field('message'), {
      prepare: seed(1),
      completion: { kind: 'value', selector: field('message'), value: REBASE_EDIT_MESSAGE },
    }),
    s(
      'edit-description',
      lessonText('rebaseEditAmendSteps', 'editDescriptionTitle'),
      lessonText('rebaseEditAmendSteps', 'editDescriptionDescription'),
      field('description'),
      { prepare: seed(2), completion: { kind: 'value', selector: field('description'), value: REBASE_EDIT_DESCRIPTION } },
    ),
    s('edit-signoff', lessonText('rebaseEditAmendSteps', 'editSignoffTitle'), lessonText('rebaseEditAmendSteps', 'editSignoffDescription'), field('signoff'), {
      prepare: seed(3),
    }),
    s(
      'edit-amend-review',
      lessonText('rebaseEditAmendSteps', 'editAmendReviewTitle'),
      lessonText('rebaseEditAmendSteps', 'editAmendReviewDescription'),
      '.staging-commit-area',
      { prepare: seed(3) },
    ),
    s(
      'edit-commit',
      lessonText('rebaseEditAmendSteps', 'editCommitTitle'),
      lessonText('rebaseEditAmendSteps', 'editCommitDescription'),
      '.staging-commit-btn',
      { prepare: seed(3), action: 'committed', completion: { kind: 'element', selector: mergeHead(5) } },
    ),
    s('edit-amended', lessonText('rebaseEditAmendSteps', 'editAmendedTitle'), lessonText('rebaseEditAmendSteps', 'editAmendedDescription'), mergeHead(5), {
      prepare: recipe('edit', 'amended'),
    }),
    s(
      'edit-main-retained',
      lessonText('rebaseEditAmendSteps', 'editMainRetainedTitle'),
      lessonText('rebaseEditAmendSteps', 'editMainRetainedDescription'),
      rebaseOriginalMain,
      { prepare: recipe('edit', 'amended') },
    ),
  ];
}
