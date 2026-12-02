import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  tagStep as s,
  tagRecipe,
  tagPanel as panel,
  tagControl as c,
  tagRow as row,
  tagName as name,
  tagDeleteDialog as dialog,
  tagConfirm,
  tagCancel,
  element,
} from './tagLessonHelpers';
import { branchControl } from './branchLessonHelpers';
import { graphRow, commitPanel } from './historyLessonHelpers';
const seed = (options: Parameters<typeof tagRecipe>[0] = {}) => tagRecipe({ created: true, message: true, ...options });
export const TUTORIAL_TAGS_DELETE: TutorialChapter = {
  id: 'tags-delete',
  section: 'repo',
  title: lessonText('tagsDelete', 'tagsDeleteTitle'),
  description: lessonText('tagsDelete', 'tagsDeleteDescription'),
  question: lessonText('tagsDelete', 'tagsDeleteQuestion'),
  keywords: tutorialKeywords(lessonText('tagsDelete', 'tagsDeleteKeywords')),
  steps: [
    s('overview', lessonText('tagsDelete', 'overviewTitle'), lessonText('tagsDelete', 'overviewDescription'), branchControl('sidebar-toggle'), {
      continue: false,
      prepare: seed({ sidebarCollapsed: true }),
    }),
    s('sidebar', lessonText('tagsDelete', 'sidebarTitle'), lessonText('tagsDelete', 'sidebarDescription'), branchControl('sidebar-toggle'), {
      prepare: seed({ sidebarCollapsed: true }),
      completion: element(panel),
    }),
    s('target', lessonText('tagsDelete', 'targetTitle'), lessonText('tagsDelete', 'targetDescription'), row(name), { prepare: seed() }),
    s('open', lessonText('tagsDelete', 'openTitle'), lessonText('tagsDelete', 'openDescription'), row(name) + ' ' + c('delete'), {
      prepare: seed(),
      gesture: 'enter',
      completion: element(dialog),
    }),
    s('name', lessonText('tagsDelete', 'nameTitle'), lessonText('tagsDelete', 'nameDescription'), dialog + ' .dialog-context-list', {
      prepare: seed({ deleting: true }),
    }),
    s('scope', lessonText('tagsDelete', 'scopeTitle'), lessonText('tagsDelete', 'scopeDescription'), dialog + ' .dialog-impact', {
      prepare: seed({ deleting: true }),
    }),
    s('cancel', lessonText('tagsDelete', 'cancelTitle'), lessonText('tagsDelete', 'cancelDescription'), tagCancel, {
      prepare: seed({ deleting: true }),
      completion: { kind: 'all', conditions: [{ kind: 'absent', selector: dialog }, element(row(name)), element(row('v1.0.0'))] },
    }),
    s('kept', lessonText('tagsDelete', 'keptTitle'), lessonText('tagsDelete', 'keptDescription'), row(name), { prepare: seed() }),
    s('retry', lessonText('tagsDelete', 'retryTitle'), lessonText('tagsDelete', 'retryDescription'), row(name) + ' ' + c('delete'), {
      prepare: seed(),
      completion: element(dialog),
    }),
    s('review', lessonText('tagsDelete', 'reviewTitle'), lessonText('tagsDelete', 'reviewDescription'), dialog, { prepare: seed({ deleting: true }) }),
    s('delete', lessonText('tagsDelete', 'deleteTitle'), lessonText('tagsDelete', 'deleteDescription'), tagConfirm, {
      prepare: seed({ deleting: true }),
      completion: {
        kind: 'all',
        conditions: [
          { kind: 'absent', selector: row(name) },
          { kind: 'absent', selector: dialog },
          element(row('v1.0.0')),
          element(graphRow(4) + '[data-commit-head="true"]'),
        ],
      },
    }),
    s('removed', lessonText('tagsDelete', 'removedTitle'), lessonText('tagsDelete', 'removedDescription'), panel, { prepare: seed({ deleted: true }) }),
    s('commit', lessonText('tagsDelete', 'commitTitle'), lessonText('tagsDelete', 'commitDescription'), graphRow(4), { prepare: seed({ deleted: true }) }),
    s('old', lessonText('tagsDelete', 'oldTitle'), lessonText('tagsDelete', 'oldDescription'), row('v1.0.0'), {
      prepare: seed({ deleted: true }),
      completion: element(commitPanel(2)),
    }),
    s('old-commit', lessonText('tagsDelete', 'oldCommitTitle'), lessonText('tagsDelete', 'oldCommitDescription'), commitPanel(2), {
      prepare: seed({ deleted: true, selected: 'old' }),
    }),
    s('finish', lessonText('tagsDelete', 'finishTitle'), lessonText('tagsDelete', 'finishDescription'), panel, { prepare: seed({ deleted: true }) }),
  ],
};
