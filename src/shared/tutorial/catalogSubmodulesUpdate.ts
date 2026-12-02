import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  submoduleStep as s,
  submoduleRecipe as seed,
  submodulePanel as panel,
  submoduleToggle as toggle,
  submoduleRow as row,
  submoduleField as field,
  submoduleControl as c,
} from './submoduleLessonHelpers';
import { branchControl, branchElement as element } from './branchLessonHelpers';
export const TUTORIAL_SUBMODULES_INITIALIZE: TutorialChapter = {
  id: 'submodules-initialize',
  section: 'repo',
  title: lessonText('submodulesUpdate', 'submodulesInitializeTitle'),
  description: lessonText('submodulesUpdate', 'submodulesInitializeDescription'),
  question: lessonText('submodulesUpdate', 'submodulesInitializeQuestion'),
  keywords: tutorialKeywords(lessonText('submodulesUpdate', 'submodulesInitializeKeywords')),
  steps: [
    s('overview', lessonText('submodulesUpdate', 'overviewTitle'), lessonText('submodulesUpdate', 'overviewDescription'), branchControl('sidebar-toggle'), {
      continue: false,
      prepare: seed({ state: 'uninitialized', sidebarCollapsed: true, collapsed: true }),
    }),
    s('sidebar', lessonText('submodulesUpdate', 'sidebarTitle'), lessonText('submodulesUpdate', 'sidebarDescription'), branchControl('sidebar-toggle'), {
      prepare: seed({ state: 'uninitialized', sidebarCollapsed: true, collapsed: true }),
      completion: element(panel),
    }),
    s('expand', lessonText('submodulesUpdate', 'expandTitle'), lessonText('submodulesUpdate', 'expandDescription'), toggle, {
      prepare: seed({ state: 'uninitialized', collapsed: true }),
      completion: element(toggle + '[aria-expanded="true"]'),
    }),
    s('state', lessonText('submodulesUpdate', 'stateTitle'), lessonText('submodulesUpdate', 'stateDescription'), field('state'), {
      prepare: seed({ state: 'uninitialized' }),
    }),
    s('target', lessonText('submodulesUpdate', 'targetTitle'), lessonText('submodulesUpdate', 'targetDescription'), field('commit'), {
      prepare: seed({ state: 'uninitialized' }),
    }),
    s('scope', lessonText('submodulesUpdate', 'scopeTitle'), lessonText('submodulesUpdate', 'scopeDescription'), c('update'), {
      prepare: seed({ state: 'uninitialized' }),
    }),
    s('update', lessonText('submodulesUpdate', 'updateTitle'), lessonText('submodulesUpdate', 'updateDescription'), c('update'), {
      prepare: seed({ state: 'uninitialized' }),
      completion: element(row + '[data-submodule-state="clean"]'),
    }),
    s('result', lessonText('submodulesUpdate', 'resultTitle'), lessonText('submodulesUpdate', 'resultDescription'), field('state'), {
      prepare: seed({ state: 'uninitialized', updated: true }),
    }),
    s('repeat', lessonText('submodulesUpdate', 'repeatTitle'), lessonText('submodulesUpdate', 'repeatDescription'), c('update'), {
      prepare: seed({ state: 'uninitialized', updated: true }),
      action: 'submodules-update-repeated',
    }),
    s('open', lessonText('submodulesUpdate', 'openTitle'), lessonText('submodulesUpdate', 'openDescription'), c('open'), {
      prepare: seed({ state: 'uninitialized', updated: true }),
      action: 'submodule-opened',
    }),
    s('done', lessonText('submodulesUpdate', 'doneTitle'), lessonText('submodulesUpdate', 'doneDescription'), panel, {
      prepare: seed({ state: 'uninitialized', updated: true, opened: true }),
    }),
  ],
};
export const TUTORIAL_SUBMODULES_UPDATE: TutorialChapter = {
  id: 'submodules-update',
  section: 'repo',
  title: lessonText('submodulesUpdate', 'submodulesUpdateTitle'),
  description: lessonText('submodulesUpdate', 'submodulesUpdateDescription'),
  question: lessonText('submodulesUpdate', 'submodulesUpdateQuestion'),
  keywords: tutorialKeywords(lessonText('submodulesUpdate', 'submodulesUpdateKeywords')),
  steps: [
    s(
      'overview',
      lessonText('submodulesUpdate', 'overviewTitleTheCheckoutCanDifferFromTheTarget'),
      lessonText('submodulesUpdate', 'overviewDescriptionTheLearningProjectExpectsV100'),
      branchControl('sidebar-toggle'),
      { continue: false, prepare: seed({ state: 'different-commit', sidebarCollapsed: true }) },
    ),
    s(
      'sidebar',
      lessonText('submodulesUpdate', 'sidebarTitleOpenTheGitSidebar'),
      lessonText('submodulesUpdate', 'sidebarDescriptionOpenTheRepositoryCardsToInspectThe'),
      branchControl('sidebar-toggle'),
      { prepare: seed({ state: 'different-commit', sidebarCollapsed: true }), completion: element(panel) },
    ),
    s(
      'state',
      lessonText('submodulesUpdate', 'stateTitleDifferentCommitCheckedOutIsNotA'),
      lessonText('submodulesUpdate', 'stateDescriptionTheWarningComparesCommitIdsWithThe'),
      field('state'),
      { prepare: seed({ state: 'different-commit' }) },
    ),
    s('commit', lessonText('submodulesUpdate', 'commitTitle'), lessonText('submodulesUpdate', 'commitDescription'), field('commit'), {
      prepare: seed({ state: 'different-commit' }),
    }),
    s('purpose', lessonText('submodulesUpdate', 'purposeTitle'), lessonText('submodulesUpdate', 'purposeDescription'), c('update'), {
      prepare: seed({ state: 'different-commit' }),
    }),
    s(
      'update',
      lessonText('submodulesUpdate', 'updateTitleRestoreV100'),
      lessonText('submodulesUpdate', 'updateDescriptionClickInitUpdateAndWatchTheHash'),
      c('update'),
      { prepare: seed({ state: 'different-commit' }), completion: element(row + '[data-submodule-state="clean"]') },
    ),
    s(
      'target',
      lessonText('submodulesUpdate', 'targetTitleTheCheckedOutCommitNowMatches'),
      lessonText('submodulesUpdate', 'targetDescriptionTheHashAndSuffixShowV10'),
      field('state'),
      { prepare: seed({ state: 'different-commit', updated: true }) },
    ),
    s('parent', lessonText('submodulesUpdate', 'parentTitle'), lessonText('submodulesUpdate', 'parentDescription'), panel, {
      prepare: seed({ state: 'different-commit', updated: true }),
    }),
    s('sync', lessonText('submodulesUpdate', 'syncTitle'), lessonText('submodulesUpdate', 'syncDescription'), c('sync'), {
      prepare: seed({ state: 'different-commit', updated: true }),
    }),
  ],
};
