import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter } from './types';
import { branchStep as s, branchControl as c, branchPanel as panel, branchRow as row, branchElement as element } from './branchLessonHelpers';
import { branchSwitchRecipe as seed } from './branchSwitchHelpers';
import { graphRow, fileRow, historyViewer as viewer } from './historyLessonHelpers';
const feature = 'feature/begruessung';
const closed = { kind: 'absent' as const, selector: '.file-viewer' };

export const TUTORIAL_BRANCHES_SWITCH: TutorialChapter = {
  id: 'branches-switch',
  section: 'repo',
  title: lessonText('branchesSwitch', 'branchesSwitchTitle'),
  description: lessonText('branchesSwitch', 'branchesSwitchDescription'),
  question: lessonText('branchesSwitch', 'branchesSwitchQuestion'),
  keywords: tutorialKeywords(lessonText('branchesSwitch', 'branchesSwitchKeywords')),
  steps: [
    s('overview', lessonText('branchesSwitch', 'overviewTitle'), lessonText('branchesSwitch', 'overviewDescription'), panel, {
      continue: false,
      prepare: seed(),
    }),
    s('starting-refs', lessonText('branchesSwitch', 'startingRefsTitle'), lessonText('branchesSwitch', 'startingRefsDescription'), row('main', true), {
      prepare: seed(),
    }),
    s('open-inspector', lessonText('branchesSwitch', 'openInspectorTitle'), lessonText('branchesSwitch', 'openInspectorDescription'), c('inspector-toggle'), {
      prepare: seed(),
      completion: element(c('open-files')),
    }),
    s('choose-files', lessonText('branchesSwitch', 'chooseFilesTitle'), lessonText('branchesSwitch', 'chooseFilesDescription'), c('open-files'), {
      prepare: seed('main', 'inspector'),
      completion: element(`${c('open-files')}[aria-pressed="true"]`),
    }),
    s('open-main', lessonText('branchesSwitch', 'openMainTitle'), lessonText('branchesSwitch', 'openMainDescription'), fileRow(), {
      prepare: seed('main', 'tree'),
      completion: element(viewer()),
    }),
    s('main-text', lessonText('branchesSwitch', 'mainTextTitle'), lessonText('branchesSwitch', 'mainTextDescription'), c('file-editor'), {
      prepare: seed('main', 'file'),
    }),
    s('close-main', lessonText('branchesSwitch', 'closeMainTitle'), lessonText('branchesSwitch', 'closeMainDescription'), c('close-file'), {
      prepare: seed('main', 'file'),
      completion: closed,
    }),
    s('choose-feature', lessonText('branchesSwitch', 'chooseFeatureTitle'), lessonText('branchesSwitch', 'chooseFeatureDescription'), row(feature), {
      prepare: seed('main', 'tree'),
      completion: element(row(feature, true)),
    }),
    s('current-feature', lessonText('branchesSwitch', 'currentFeatureTitle'), lessonText('branchesSwitch', 'currentFeatureDescription'), row(feature, true), {
      prepare: seed(feature, 'tree'),
    }),
    s(
      'feature-reference',
      lessonText('branchesSwitch', 'featureReferenceTitle'),
      lessonText('branchesSwitch', 'featureReferenceDescription'),
      `${graphRow(3)} .commit-refs`,
      { prepare: seed(feature, 'tree') },
    ),
    s(
      'retained-main',
      lessonText('branchesSwitch', 'retainedMainTitle'),
      lessonText('branchesSwitch', 'retainedMainDescription'),
      `${graphRow(4)} .commit-refs`,
      { prepare: seed(feature, 'tree') },
    ),
    s('older-tree', lessonText('branchesSwitch', 'olderTreeTitle'), lessonText('branchesSwitch', 'olderTreeDescription'), fileRow(), {
      prepare: seed(feature, 'tree'),
    }),
    s('open-older', lessonText('branchesSwitch', 'openOlderTitle'), lessonText('branchesSwitch', 'openOlderDescription'), fileRow(), {
      prepare: seed(feature, 'tree'),
      completion: element(viewer()),
    }),
    s('older-text', lessonText('branchesSwitch', 'olderTextTitle'), lessonText('branchesSwitch', 'olderTextDescription'), c('file-editor'), {
      prepare: seed(feature, 'file'),
    }),
    s('close-older', lessonText('branchesSwitch', 'closeOlderTitle'), lessonText('branchesSwitch', 'closeOlderDescription'), c('close-file'), {
      prepare: seed(feature, 'file'),
      completion: closed,
    }),
    s('keyboard-main', lessonText('branchesSwitch', 'keyboardMainTitle'), lessonText('branchesSwitch', 'keyboardMainDescription'), row('main'), {
      prepare: seed(feature, 'tree'),
      gesture: 'enter',
      completion: element(row('main', true)),
    }),
    s(
      'main-reference',
      lessonText('branchesSwitch', 'mainReferenceTitle'),
      lessonText('branchesSwitch', 'mainReferenceDescription'),
      `${graphRow(4)} .commit-refs`,
      { prepare: seed('main', 'tree') },
    ),
    s('open-again', lessonText('branchesSwitch', 'openAgainTitle'), lessonText('branchesSwitch', 'openAgainDescription'), fileRow(), {
      prepare: seed('main', 'tree'),
      completion: element(viewer()),
    }),
    s('restored-text', lessonText('branchesSwitch', 'restoredTextTitle'), lessonText('branchesSwitch', 'restoredTextDescription'), c('file-editor'), {
      prepare: seed('main', 'file'),
    }),
    s('close-again', lessonText('branchesSwitch', 'closeAgainTitle'), lessonText('branchesSwitch', 'closeAgainDescription'), c('close-file'), {
      prepare: seed('main', 'file'),
      completion: closed,
    }),
    s('keyboard-feature', lessonText('branchesSwitch', 'keyboardFeatureTitle'), lessonText('branchesSwitch', 'keyboardFeatureDescription'), row(feature), {
      prepare: seed('main', 'tree'),
      gesture: 'space',
      completion: element(row(feature, true)),
    }),
    s('keyboard-state', lessonText('branchesSwitch', 'keyboardStateTitle'), lessonText('branchesSwitch', 'keyboardStateDescription'), row(feature, true), {
      prepare: seed(feature, 'tree'),
    }),
    s('return-main', lessonText('branchesSwitch', 'returnMainTitle'), lessonText('branchesSwitch', 'returnMainDescription'), row('main'), {
      prepare: seed(feature, 'tree'),
      completion: element(row('main', true)),
    }),
    s('preserved-history', lessonText('branchesSwitch', 'preservedHistoryTitle'), lessonText('branchesSwitch', 'preservedHistoryDescription'), c('graph'), {
      prepare: seed('main', 'tree'),
    }),
    s('open-staging', lessonText('branchesSwitch', 'openStagingTitle'), lessonText('branchesSwitch', 'openStagingDescription'), c('open-staging'), {
      prepare: seed('main', 'tree'),
      completion: element(`${c('open-staging')}[aria-pressed="true"]`),
    }),
    s('clean', lessonText('branchesSwitch', 'cleanTitle'), lessonText('branchesSwitch', 'cleanDescription'), c('staging'), {
      prepare: seed('main', 'inspector'),
    }),
    s('finish', lessonText('branchesSwitch', 'finishTitle'), lessonText('branchesSwitch', 'finishDescription'), panel, { prepare: seed('main', 'inspector') }),
  ].flatMap(withTextViewSteps({ 'open-main': 'README.md', 'open-older': 'README.md', 'open-again': 'README.md' })),
};
