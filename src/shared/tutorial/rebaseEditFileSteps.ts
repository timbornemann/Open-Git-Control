import { lessonText } from './messages';
import type { TutorialStep } from './types';
import { rebaseStep as s } from './rebaseLessonHelpers';
import { rebasePauseRecipe as recipe, rebaseControl } from './rebasePauseLessonHelpers';
import { REBASE_LICENSE_EDIT, type RebasePauseKind } from './rebasePauseExamples';
import { fileControl as c, fileRow, fileTab } from './fileLessonHelpers';
import { historyViewer } from './historyLessonHelpers';
import { stagingRow, tree } from './stagingLessonHelpers';
import { element } from './mergeLessonHelpers';
export function rebaseEditFileSteps(kind: RebasePauseKind): TutorialStep[] {
  const viewer = historyViewer('unstaged', 'LICENSE');
  return [
    s('edit-tree', lessonText('rebaseEditFileSteps', 'editTreeTitle'), lessonText('rebaseEditFileSteps', 'editTreeDescription'), c('open-files'), {
      prepare: recipe(kind, 'staging'),
      completion: element(c('open-files') + '[aria-pressed="true"]'),
    }),
    s('edit-open', lessonText('rebaseEditFileSteps', 'editOpenTitle'), lessonText('rebaseEditFileSteps', 'editOpenDescription'), fileRow('LICENSE'), {
      prepare: recipe(kind, 'tree'),
      completion: element(viewer),
    }),
    s('edit-text', lessonText('rebaseEditFileSteps', 'editTextTitle'), lessonText('rebaseEditFileSteps', 'editTextDescription'), fileTab('text'), {
      prepare: recipe(kind, 'file'),
      completion: element(viewer + '[data-tab="text"]'),
    }),
    s('edit-file', lessonText('rebaseEditFileSteps', 'editFileTitle'), lessonText('rebaseEditFileSteps', 'editFileDescription'), c('file-editor'), {
      prepare: recipe(kind, 'file'),
      completion: { kind: 'value', selector: c('file-editor'), value: REBASE_LICENSE_EDIT },
    }),
    s(
      'edit-draft',
      lessonText('rebaseEditFileSteps', 'editDraftTitle'),
      lessonText('rebaseEditFileSteps', 'editDraftDescription'),
      viewer + '[data-dirty="true"]',
      { prepare: recipe(kind, 'draft') },
    ),
    s('edit-save', lessonText('rebaseEditFileSteps', 'editSaveTitle'), lessonText('rebaseEditFileSteps', 'editSaveDescription'), c('save-file'), {
      prepare: recipe(kind, 'draft'),
      completion: tree([], ['LICENSE'], [], { content: [{ path: 'LICENSE', source: 'worktree', value: REBASE_LICENSE_EDIT }] }),
    }),
    s(
      'edit-saved',
      lessonText('rebaseEditFileSteps', 'editSavedTitle'),
      lessonText('rebaseEditFileSteps', 'editSavedDescription'),
      viewer + '[data-dirty="false"]',
      { prepare: recipe(kind, 'saved') },
    ),
    s('edit-close', lessonText('rebaseEditFileSteps', 'editCloseTitle'), lessonText('rebaseEditFileSteps', 'editCloseDescription'), c('close-file'), {
      prepare: recipe(kind, 'saved'),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s('edit-staging', lessonText('rebaseEditFileSteps', 'editStagingTitle'), lessonText('rebaseEditFileSteps', 'editStagingDescription'), c('open-staging'), {
      prepare: recipe(kind, 'changed'),
      completion: { kind: 'all', conditions: [element(c('open-staging') + '[aria-pressed="true"]'), element(stagingRow('unstaged', 'LICENSE'))] },
    }),
    s(
      'edit-index',
      lessonText('rebaseEditFileSteps', 'editIndexTitle'),
      lessonText('rebaseEditFileSteps', 'editIndexDescription'),
      stagingRow('unstaged', 'LICENSE') + ' ' + c('stage-file'),
      {
        prepare: recipe(kind, 'changed'),
        completion: tree(['LICENSE'], [], [], { content: [{ path: 'LICENSE', source: 'index', value: REBASE_LICENSE_EDIT }] }),
      },
    ),
    s(
      'edit-staged',
      lessonText('rebaseEditFileSteps', 'editStagedTitle'),
      kind === 'edit'
        ? lessonText('rebaseEditFileSteps', 'editStagedDescriptionVariantKindEdit')
        : lessonText('rebaseEditFileSteps', 'editStagedDescriptionVariantOther'),
      stagingRow('staged', 'LICENSE'),
      { prepare: recipe(kind, 'staged') },
    ),
    ...(kind === 'staged'
      ? [
          s(
            'staged-message',
            lessonText('rebaseEditFileSteps', 'stagedMessageTitle'),
            lessonText('rebaseEditFileSteps', 'stagedMessageDescription'),
            rebaseControl('continue'),
            { prepare: recipe(kind, 'staged') },
          ),
        ]
      : []),
  ];
}
