import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { diffStep as s, diffControl as c, diffRow as row, block, blockControl as button, diffRecipe as seed, diffState, viewer } from './diffLessonHelpers';
import { element } from './stagingLessonHelpers';
const emptyIndex = seed('first', 'staged', { click: [button('unstage')], ready: '.diff-empty-state' });

export const TUTORIAL_DIFF_HUNKS: TutorialChapter = {
  id: 'diff-hunks',
  section: 'repo',
  title: lessonText('diffHunks', 'diffHunksTitle'),
  description: lessonText('diffHunks', 'diffHunksDescription'),
  question: lessonText('diffHunks', 'diffHunksQuestion'),
  keywords: tutorialKeywords(lessonText('diffHunks', 'diffHunksKeywords')),
  steps: [
    s('overview', lessonText('diffHunks', 'overviewTitle'), lessonText('diffHunks', 'overviewDescription'), row('unstaged'), {
      continue: false,
      openView: undefined,
    }),
    s('open-diff', lessonText('diffHunks', 'openDiffTitle'), lessonText('diffHunks', 'openDiffDescription'), row('unstaged'), {
      openView: undefined,
      completion: element(`${viewer}[data-source="unstaged"] ${block(2)}`),
    }),
    s('header', lessonText('diffHunks', 'headerTitle'), lessonText('diffHunks', 'headerDescription'), `${block()} .diff-hunk-header`),
    s('first-block', lessonText('diffHunks', 'firstBlockTitle'), lessonText('diffHunks', 'firstBlockDescription'), block()),
    s('next-block', lessonText('diffHunks', 'nextBlockTitle'), lessonText('diffHunks', 'nextBlockDescription'), c('next-hunk'), {
      completion: element(`${block(2)}.active`),
    }),
    s('second-block', lessonText('diffHunks', 'secondBlockTitle'), lessonText('diffHunks', 'secondBlockDescription'), block(2), {
      prepare: seed('head', 'unstaged', { click: [c('next-hunk')] }),
    }),
    s('previous-block', lessonText('diffHunks', 'previousBlockTitle'), lessonText('diffHunks', 'previousBlockDescription'), c('previous-hunk'), {
      prepare: seed('head', 'unstaged', { click: [c('next-hunk')] }),
      completion: element(`${block()}.active`),
    }),
    s('scope', lessonText('diffHunks', 'scopeTitle'), lessonText('diffHunks', 'scopeDescription'), button('stage')),
    s('stage-first', lessonText('diffHunks', 'stageFirstTitle'), lessonText('diffHunks', 'stageFirstDescription'), button('stage'), {
      completion: diffState('first'),
    }),
    s('close-working', lessonText('diffHunks', 'closeWorkingTitle'), lessonText('diffHunks', 'closeWorkingDescription'), c('close-file'), {
      prepare: seed('first'),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('split-state', lessonText('diffHunks', 'splitStateTitle'), lessonText('diffHunks', 'splitStateDescription'), row('staged'), {
      openView: undefined,
      prepare: seed('first'),
    }),
    s('open-index', lessonText('diffHunks', 'openIndexTitle'), lessonText('diffHunks', 'openIndexDescription'), row('staged'), {
      openView: undefined,
      prepare: seed('first'),
      completion: element(`${viewer}[data-source="staged"] ${block()}`),
    }),
    s('index-diff', lessonText('diffHunks', 'indexDiffTitle'), lessonText('diffHunks', 'indexDiffDescription'), block(), { prepare: seed('first', 'staged') }),
    s('unstage-first', lessonText('diffHunks', 'unstageFirstTitle'), lessonText('diffHunks', 'unstageFirstDescription'), button('unstage'), {
      prepare: seed('first', 'staged'),
      completion: diffState('head'),
    }),
    s('empty-index', lessonText('diffHunks', 'emptyIndexTitle'), lessonText('diffHunks', 'emptyIndexDescription'), '.diff-empty-state', {
      prepare: emptyIndex,
    }),
    s('close-index', lessonText('diffHunks', 'closeIndexTitle'), lessonText('diffHunks', 'closeIndexDescription'), c('close-file'), {
      prepare: emptyIndex,
      completion: { kind: 'absent', selector: viewer },
    }),
    s('finish', lessonText('diffHunks', 'finishTitle'), lessonText('diffHunks', 'finishDescription'), c('staging'), { openView: undefined }),
  ],
};
