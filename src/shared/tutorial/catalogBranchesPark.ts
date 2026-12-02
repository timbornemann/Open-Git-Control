import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { branchStep, branchControl as c, branchRow as row, branchElement as element } from './branchLessonHelpers';
import { carryBranch, carryButton as button, carryField as field } from './branchCarryHelpers';
import { branchParkRecipe as seed, parkName as name, parkResult, stashEntry as entry, stashAction as action, stashFile as file } from './branchParkHelpers';
const s: typeof branchStep = (id, title, description, target, extra) => branchStep(id, title, description, target, { inspector: 'staging', ...extra });
export const TUTORIAL_BRANCHES_PARK: TutorialChapter = {
  id: 'branches-park',
  section: 'repo',
  title: lessonText('branchesPark', 'branchesParkTitle'),
  description: lessonText('branchesPark', 'branchesParkDescription'),
  question: lessonText('branchesPark', 'branchesParkQuestion'),
  keywords: tutorialKeywords(lessonText('branchesPark', 'branchesParkKeywords')),
  steps: [
    s('overview', lessonText('branchesPark', 'overviewTitle'), lessonText('branchesPark', 'overviewDescription'), c('staging'), {
      continue: false,
      prepare: seed(),
    }),
    s('request', lessonText('branchesPark', 'requestTitle'), lessonText('branchesPark', 'requestDescription'), row(carryBranch), {
      prepare: seed(),
      completion: element('.branch-change-files'),
    }),
    s('review', lessonText('branchesPark', 'reviewTitle'), lessonText('branchesPark', 'reviewDescription'), '.branch-change-files', {
      prepare: seed('review'),
    }),
    s('next', lessonText('branchesPark', 'nextTitle'), lessonText('branchesPark', 'nextDescription'), button('confirm'), {
      prepare: seed('review'),
      completion: element(field),
    }),
    s('name', lessonText('branchesPark', 'nameTitle'), lessonText('branchesPark', 'nameDescription'), field, {
      prepare: seed('choice', { name: ['', ''] }),
      completion: { kind: 'value', selector: field, value: name },
    }),
    s('choice', lessonText('branchesPark', 'choiceTitle'), lessonText('branchesPark', 'choiceDescription'), button('secondary'), { prepare: seed('choice') }),
    s('park', lessonText('branchesPark', 'parkTitle'), lessonText('branchesPark', 'parkDescription'), button('secondary'), {
      prepare: seed('choice'),
      completion: {
        kind: 'all',
        conditions: [element(parkResult), element(row(carryBranch, true)), { kind: 'working-tree', staged: [], unstaged: [], untracked: [] }],
      },
    }),
    s('result', lessonText('branchesPark', 'resultTitle'), lessonText('branchesPark', 'resultDescription'), parkResult, { prepare: seed('result') }),
    s('close', lessonText('branchesPark', 'closeTitle'), lessonText('branchesPark', 'closeDescription'), button('cancel'), {
      prepare: seed('result'),
      completion: { kind: 'absent', selector: '[role="dialog"]' },
    }),
    s('clean', lessonText('branchesPark', 'cleanTitle'), lessonText('branchesPark', 'cleanDescription'), c('staging'), { prepare: seed('parked') }),
    s('head', lessonText('branchesPark', 'headTitle'), lessonText('branchesPark', 'headDescription'), row(carryBranch, true), { prepare: seed('parked') }),
    s('objects', lessonText('branchesPark', 'objectsTitle'), lessonText('branchesPark', 'objectsDescription'), c('graph'), { prepare: seed('parked') }),
    s('open-stashes', lessonText('branchesPark', 'openStashesTitle'), lessonText('branchesPark', 'openStashesDescription'), c('stash-panel-toggle'), {
      prepare: seed('parked'),
      completion: element(entry),
    }),
    s('saved-name', lessonText('branchesPark', 'savedNameTitle'), lessonText('branchesPark', 'savedNameDescription', { stashRef: 'stash@{0}' }), entry, {
      prepare: seed('parked', { stashes: true }),
    }),
    s('files', lessonText('branchesPark', 'filesTitle'), lessonText('branchesPark', 'filesDescription'), action('files'), {
      prepare: seed('parked', { stashes: true }),
      completion: element(file('notes.txt')),
    }),
    s('file-list', lessonText('branchesPark', 'fileListTitle'), lessonText('branchesPark', 'fileListDescription'), entry + ' .stash-file-list', {
      prepare: seed('parked', { stashes: true, files: true }),
    }),
    s('hide-files', lessonText('branchesPark', 'hideFilesTitle'), lessonText('branchesPark', 'hideFilesDescription'), action('files'), {
      prepare: seed('parked', { stashes: true, files: true }),
      completion: { kind: 'absent', selector: entry + ' .stash-file-list' },
    }),
    s('restore-route', lessonText('branchesPark', 'restoreRouteTitle'), lessonText('branchesPark', 'restoreRouteDescription'), action('apply'), {
      prepare: seed('parked', { stashes: true }),
    }),
    s('collapse', lessonText('branchesPark', 'collapseTitle'), lessonText('branchesPark', 'collapseDescription'), c('stash-panel-toggle'), {
      prepare: seed('parked', { stashes: true }),
      completion: element(c('stash-panel-toggle') + '[aria-expanded="false"]'),
    }),
    s('finish', lessonText('branchesPark', 'finishTitle'), lessonText('branchesPark', 'finishDescription'), c('staging'), { prepare: seed('parked') }),
  ],
};
