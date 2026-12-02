import { expectedUiText } from './expectedUiText';
import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  branchStep as s,
  branchRecipe as seed,
  branchControl as c,
  branchPanel as panel,
  branchRow as row,
  invalidBranchName,
  branchName as name,
  branchElement as element,
  branchValue as value,
} from './branchLessonHelpers';
import { graphRow } from './historyLessonHelpers';

const missingQuery = lessonText('branches', 'missingQuery');
export const TUTORIAL_BRANCHES: TutorialChapter = {
  id: 'branches',
  section: 'repo',
  title: lessonText('branches', 'branchesTitle'),
  description: lessonText('branches', 'branchesDescription'),
  question: lessonText('branches', 'branchesQuestion'),
  keywords: tutorialKeywords(lessonText('branches', 'branchesKeywords')),
  steps: [
    s('overview', lessonText('branches', 'overviewTitle'), lessonText('branches', 'overviewDescription'), c('sidebar-toggle'), {
      continue: false,
      prepare: seed({ sidebarCollapsed: true }),
    }),
    s('open-sidebar', lessonText('branches', 'openSidebarTitle'), lessonText('branches', 'openSidebarDescription'), c('sidebar-toggle'), {
      prepare: seed({ sidebarCollapsed: true }),
      completion: element(panel),
    }),
    s('local', lessonText('branches', 'localTitle'), lessonText('branches', 'localDescription'), row('main'), { prepare: seed() }),
    s('head', lessonText('branches', 'headTitle'), lessonText('branches', 'headDescription'), `${row('main')} .branch-head-badge`, { prepare: seed() }),
    s('remote', lessonText('branches', 'remoteTitle'), lessonText('branches', 'remoteDescription'), row('remotes/origin/main'), { prepare: seed() }),
    s('collapse', lessonText('branches', 'collapseTitle'), lessonText('branches', 'collapseDescription'), `${panel} .repo-card-toggle`, {
      prepare: seed(),
      completion: element(`${panel} .repo-card-toggle[aria-expanded="false"]`),
    }),
    s('collapsed', lessonText('branches', 'collapsedTitle'), lessonText('branches', 'collapsedDescription'), panel, { prepare: seed({ collapsed: true }) }),
    s('expand', lessonText('branches', 'expandTitle'), lessonText('branches', 'expandDescription'), `${panel} .repo-card-toggle`, {
      prepare: seed({ collapsed: true }),
      completion: element(c('branch-filter')),
    }),
    s('search', lessonText('branches', 'searchTitle'), lessonText('branches', 'searchDescription'), c('branch-filter'), {
      prepare: seed(),
      completion: value(c('branch-filter'), 'feature/begruessung'),
    }),
    s('search-result', lessonText('branches', 'searchResultTitle'), lessonText('branches', 'searchResultDescription'), row('feature/begruessung'), {
      prepare: seed({ query: 'feature/begruessung' }),
    }),
    s('no-match', lessonText('branches', 'noMatchTitle'), lessonText('branches', 'noMatchDescription', { query: missingQuery }), c('branch-filter'), {
      prepare: seed({ query: 'feature/begruessung' }),
      completion: { kind: 'all', conditions: [value(c('branch-filter'), missingQuery), element(`${panel}:not(:has([data-branch-name]))`)] },
    }),
    s('empty', lessonText('branches', 'emptyTitle'), lessonText('branches', 'emptyDescription'), `${panel} .repo-card-scroll`, {
      prepare: seed({ query: missingQuery }),
    }),
    s('clear', lessonText('branches', 'clearTitle'), lessonText('branches', 'clearDescription'), c('branch-filter'), {
      prepare: seed({ query: missingQuery }),
      completion: { kind: 'all', conditions: [value(c('branch-filter'), ''), element(row('main', true))] },
    }),
    s('open-create', lessonText('branches', 'openCreateTitle'), lessonText('branches', 'openCreateDescription'), c('create-branch'), {
      prepare: seed(),
      completion: element(c('branch-name')),
    }),
    s('name-rules', lessonText('branches', 'nameRulesTitle'), lessonText('branches', 'nameRulesDescription'), c('branch-name'), {
      prepare: seed({ creating: true }),
    }),
    s(
      'invalid-name',
      lessonText('branches', 'invalidNameTitle'),
      lessonText('branches', 'invalidNameDescription', { name: invalidBranchName }),
      c('branch-name'),
      {
        prepare: seed({ creating: true }),
        completion: value(c('branch-name'), invalidBranchName),
      },
    ),
    s('invalid-submit', lessonText('branches', 'invalidSubmitTitle'), lessonText('branches', 'invalidSubmitDescription'), c('branch-name'), {
      prepare: seed({ creating: true, name: invalidBranchName }),
      completion: {
        kind: 'feedback',
        trigger: c('branch-name'),
        message: expectedUiText('common', 'generated.components.layout.hooks.userepositorydomain.invalid_branch_name_please_check_the_input_b2af4b45'),
        error: true,
      },
    }),
    s(
      'correct-name',
      lessonText('branches', 'correctNameTitle'),
      lessonText('branches', 'correctNameDescription'),
      `:is(${c('branch-name')}, [role="dialog"])`,
      {
        prepare: seed({ creating: true, name: invalidBranchName }),
        completion: {
          kind: 'any',
          conditions: [value(c('branch-name'), name), { kind: 'all', conditions: [element(row(name, true)), element(c('dialog-cancel'))] }],
        },
      },
    ),
    s('create', lessonText('branches', 'createTitle'), lessonText('branches', 'createDescription'), `:is(${c('branch-name')}, [role="dialog"])`, {
      prepare: seed({ creating: true, name }),
      completion: { kind: 'all', conditions: [element(row(name, true)), element(c('dialog-cancel'))] },
    }),
    s('local-created', lessonText('branches', 'localCreatedTitle'), lessonText('branches', 'localCreatedDescription'), '[role="dialog"]', {
      prepare: seed({ publication: true }),
    }),
    s('decline-publication', lessonText('branches', 'declinePublicationTitle'), lessonText('branches', 'declinePublicationDescription'), c('dialog-cancel'), {
      prepare: seed({ publication: true }),
      completion: { kind: 'all', conditions: [{ kind: 'absent', selector: '[role="dialog"]' }, element(row(name, true))] },
    }),
    s('new-head', lessonText('branches', 'newHeadTitle'), lessonText('branches', 'newHeadDescription'), row(name, true), {
      prepare: seed({ created: true, current: name }),
    }),
    s('same-commit', lessonText('branches', 'sameCommitTitle'), lessonText('branches', 'sameCommitDescription'), `${graphRow(4)} .commit-refs`, {
      prepare: seed({ created: true, current: name }),
    }),
    s('switch-main', lessonText('branches', 'switchMainTitle'), lessonText('branches', 'switchMainDescription'), row('main'), {
      prepare: seed({ created: true, current: name }),
      completion: element(row('main', true)),
    }),
    s('kept', lessonText('branches', 'keptTitle'), lessonText('branches', 'keptDescription'), row(name, false), { prepare: seed({ created: true }) }),
    s('merge', lessonText('branches', 'mergeTitle'), lessonText('branches', 'mergeDescription'), panel, { prepare: seed({ created: true }) }),
    s('tags', lessonText('branches', 'tagsTitle'), lessonText('branches', 'tagsDescription'), '.sidebar', { prepare: seed({ created: true }) }),
    s('finish', lessonText('branches', 'finishTitle'), lessonText('branches', 'finishDescription'), panel, { prepare: seed({ created: true }) }),
  ],
};
