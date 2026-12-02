import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  branchStep as s,
  branchControl as c,
  branchPanel as panel,
  branchRow as row,
  invalidBranchName,
  branchName as original,
  branchElement as element,
  branchValue as value,
} from './branchLessonHelpers';
import {
  branchManageRecipe as seed,
  renamedBranch as renamed,
  branchMenu as menu,
  branchAction as action,
  renameField as field,
  dialogAction as dialog,
} from './branchManageHelpers';
const menuClosed = { kind: 'absent' as const, selector: c('branch-menu') };
const dialogClosed = { kind: 'absent' as const, selector: '[role="dialog"]' };
export const TUTORIAL_BRANCHES_MANAGE: TutorialChapter = {
  id: 'branches-manage',
  section: 'repo',
  title: lessonText('branchesManage', 'branchesManageTitle'),
  description: lessonText('branchesManage', 'branchesManageDescription'),
  question: lessonText('branchesManage', 'branchesManageQuestion'),
  keywords: tutorialKeywords(lessonText('branchesManage', 'branchesManageKeywords')),
  steps: [
    s('overview', lessonText('branchesManage', 'overviewTitle'), lessonText('branchesManage', 'overviewDescription'), panel, {
      continue: false,
      prepare: seed(),
    }),
    s('branch-menu', lessonText('branchesManage', 'branchMenuTitle'), lessonText('branchesManage', 'branchMenuDescription'), row(original), {
      prepare: seed(),
      gesture: 'contextmenu',
      completion: element(menu(original)),
    }),
    s('menu-target', lessonText('branchesManage', 'menuTargetTitle'), lessonText('branchesManage', 'menuTargetDescription'), menu(original), {
      prepare: seed({ menu: original }),
    }),
    s('rename', lessonText('branchesManage', 'renameTitle'), lessonText('branchesManage', 'renameDescription'), action('rename'), {
      prepare: seed({ menu: original }),
      completion: element(field),
    }),
    s('existing-name', lessonText('branchesManage', 'existingNameTitle'), lessonText('branchesManage', 'existingNameDescription'), field, {
      prepare: seed({ dialog: 'rename' }),
    }),
    s(
      'invalid-name',
      lessonText('branchesManage', 'invalidNameTitle'),
      lessonText('branchesManage', 'invalidNameDescription', { name: invalidBranchName }),
      field,
      {
        prepare: seed({ dialog: 'rename' }),
        completion: value(field, invalidBranchName),
      },
    ),
    s('invalid-explained', lessonText('branchesManage', 'invalidExplainedTitle'), lessonText('branchesManage', 'invalidExplainedDescription'), field, {
      prepare: seed({ dialog: 'rename', value: invalidBranchName }),
    }),
    s('cancel-rename', lessonText('branchesManage', 'cancelRenameTitle'), lessonText('branchesManage', 'cancelRenameDescription'), dialog('cancel'), {
      prepare: seed({ dialog: 'rename', value: invalidBranchName }),
      completion: { kind: 'all', conditions: [dialogClosed, element(row(original))] },
    }),
    s('unchanged', lessonText('branchesManage', 'unchangedTitle'), lessonText('branchesManage', 'unchangedDescription'), row(original), { prepare: seed() }),
    s('rename-menu', lessonText('branchesManage', 'renameMenuTitle'), lessonText('branchesManage', 'renameMenuDescription'), row(original), {
      prepare: seed(),
      gesture: 'contextmenu',
      completion: element(menu(original)),
    }),
    s('rename-again', lessonText('branchesManage', 'renameAgainTitle'), lessonText('branchesManage', 'renameAgainDescription'), action('rename'), {
      prepare: seed({ menu: original }),
      completion: element(field),
    }),
    s('new-name', lessonText('branchesManage', 'newNameTitle'), lessonText('branchesManage', 'newNameDescription'), ':is(' + field + ',' + row(renamed) + ')', {
      prepare: seed({ dialog: 'rename' }),
      completion: { kind: 'any', conditions: [value(field, renamed), element(row(renamed))] },
    }),
    s(
      'confirm-rename',
      lessonText('branchesManage', 'confirmRenameTitle'),
      lessonText('branchesManage', 'confirmRenameDescription'),
      ':is(' + dialog('confirm') + ',' + row(renamed) + ')',
      {
        prepare: seed({ dialog: 'rename', value: renamed }),
        completion: { kind: 'all', conditions: [element(row(renamed)), element(panel + ':not(:has([data-branch-name="feature/lernen"]))')] },
      },
    ),
    s('renamed', lessonText('branchesManage', 'renamedTitle'), lessonText('branchesManage', 'renamedDescription'), row(renamed), {
      prepare: seed({ renamed: true }),
    }),
    s('current-menu', lessonText('branchesManage', 'currentMenuTitle'), lessonText('branchesManage', 'currentMenuDescription'), row('main'), {
      prepare: seed({ renamed: true }),
      gesture: 'contextmenu',
      completion: element(menu('main')),
    }),
    s('current-explained', lessonText('branchesManage', 'currentExplainedTitle'), lessonText('branchesManage', 'currentExplainedDescription'), menu('main'), {
      prepare: seed({ renamed: true, menu: 'main' }),
    }),
    s('close-current', lessonText('branchesManage', 'closeCurrentTitle'), lessonText('branchesManage', 'closeCurrentDescription'), menu('main'), {
      prepare: seed({ renamed: true, menu: 'main' }),
      gesture: 'escape',
      completion: menuClosed,
    }),
    s('switch-renamed', lessonText('branchesManage', 'switchRenamedTitle'), lessonText('branchesManage', 'switchRenamedDescription'), row(renamed), {
      prepare: seed({ renamed: true }),
      completion: element(row(renamed, true)),
    }),
    s('primary-menu', lessonText('branchesManage', 'primaryMenuTitle'), lessonText('branchesManage', 'primaryMenuDescription'), row('main'), {
      prepare: seed({ renamed: true, active: true }),
      gesture: 'contextmenu',
      completion: element(menu('main')),
    }),
    s(
      'primary-protection',
      lessonText('branchesManage', 'primaryProtectionTitle'),
      lessonText('branchesManage', 'primaryProtectionDescription'),
      action('delete'),
      { prepare: seed({ renamed: true, active: true, menu: 'main' }) },
    ),
    s('close-primary', lessonText('branchesManage', 'closePrimaryTitle'), lessonText('branchesManage', 'closePrimaryDescription'), menu('main'), {
      prepare: seed({ renamed: true, active: true, menu: 'main' }),
      gesture: 'escape',
      completion: menuClosed,
    }),
    s('return-main', lessonText('branchesManage', 'returnMainTitle'), lessonText('branchesManage', 'returnMainDescription'), row('main'), {
      prepare: seed({ renamed: true, active: true }),
      completion: element(row('main', true)),
    }),
    s('delete-menu', lessonText('branchesManage', 'deleteMenuTitle'), lessonText('branchesManage', 'deleteMenuDescription'), row(renamed), {
      prepare: seed({ renamed: true }),
      gesture: 'contextmenu',
      completion: element(menu(renamed)),
    }),
    s('delete', lessonText('branchesManage', 'deleteTitle'), lessonText('branchesManage', 'deleteDescription'), action('delete'), {
      prepare: seed({ renamed: true, menu: renamed }),
      completion: element(dialog('confirm')),
    }),
    s('review-delete', lessonText('branchesManage', 'reviewDeleteTitle'), lessonText('branchesManage', 'reviewDeleteDescription'), '[role="dialog"]', {
      prepare: seed({ renamed: true, dialog: 'delete' }),
    }),
    s('cancel-delete', lessonText('branchesManage', 'cancelDeleteTitle'), lessonText('branchesManage', 'cancelDeleteDescription'), dialog('cancel'), {
      prepare: seed({ renamed: true, dialog: 'delete' }),
      completion: { kind: 'all', conditions: [dialogClosed, element(row(renamed))] },
    }),
    s('kept-after-cancel', lessonText('branchesManage', 'keptAfterCancelTitle'), lessonText('branchesManage', 'keptAfterCancelDescription'), row(renamed), {
      prepare: seed({ renamed: true }),
    }),
    s('retry-menu', lessonText('branchesManage', 'retryMenuTitle'), lessonText('branchesManage', 'retryMenuDescription'), row(renamed), {
      prepare: seed({ renamed: true }),
      gesture: 'contextmenu',
      completion: element(menu(renamed)),
    }),
    s('retry-delete', lessonText('branchesManage', 'retryDeleteTitle'), lessonText('branchesManage', 'retryDeleteDescription'), action('delete'), {
      prepare: seed({ renamed: true, menu: renamed }),
      completion: element(dialog('confirm')),
    }),
    s('confirm-delete', lessonText('branchesManage', 'confirmDeleteTitle'), lessonText('branchesManage', 'confirmDeleteDescription'), dialog('confirm'), {
      prepare: seed({ renamed: true, dialog: 'delete' }),
      completion: { kind: 'all', conditions: [dialogClosed, element(panel + ':not(:has([data-branch-name="feature/kapitel"]))')] },
    }),
    s('deleted', lessonText('branchesManage', 'deletedTitle'), lessonText('branchesManage', 'deletedDescription'), panel, { prepare: seed({ deleted: true }) }),
    s('finish', lessonText('branchesManage', 'finishTitle'), lessonText('branchesManage', 'finishDescription'), panel, { prepare: seed({ deleted: true }) }),
  ],
};
