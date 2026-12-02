import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  diffStep as s,
  diffControl as c,
  diffRow as row,
  block,
  selectionUnit as unit,
  selectionCount as count,
  diffRecipe as seed,
  diffState,
  viewer,
} from './diffLessonHelpers';
import { element } from './stagingLessonHelpers';
const selected = (index = 0) => `${unit(index)}[aria-pressed="true"]`;
const pair = seed('head', 'unstaged', { click: [unit()] });
const range = seed('head', 'unstaged', { click: [unit(), unit(1)] });
const two = `${viewer}:has(${selected()}):has(${selected(1)}):not(:has(${selected(2)})) ${count(2)}`;
const emptyIndex = seed('greeting', 'staged', { click: [unit()], submit: c('apply-line-selection'), ready: '.diff-empty-state' });

export const TUTORIAL_DIFF_LINES: TutorialChapter = {
  id: 'diff-lines',
  section: 'repo',
  title: lessonText('diffLines', 'diffLinesTitle'),
  description: lessonText('diffLines', 'diffLinesDescription'),
  question: lessonText('diffLines', 'diffLinesQuestion'),
  keywords: tutorialKeywords(lessonText('diffLines', 'diffLinesKeywords')),
  steps: [
    s('overview', lessonText('diffLines', 'overviewTitle'), lessonText('diffLines', 'overviewDescription'), row('unstaged'), {
      continue: false,
      openView: undefined,
    }),
    s('open-diff', lessonText('diffLines', 'openDiffTitle'), lessonText('diffLines', 'openDiffDescription'), row('unstaged'), {
      openView: undefined,
      completion: element(`${viewer} ${unit()}`),
    }),
    s('pairs', lessonText('diffLines', 'pairsTitle'), lessonText('diffLines', 'pairsDescription'), block()),
    s('select-first', lessonText('diffLines', 'selectFirstTitle'), lessonText('diffLines', 'selectFirstDescription'), unit(), {
      completion: element(selected()),
    }),
    s('pair-selected', lessonText('diffLines', 'pairSelectedTitle'), lessonText('diffLines', 'pairSelectedDescription'), count(1), { prepare: pair }),
    s('deselect-first', lessonText('diffLines', 'deselectFirstTitle'), lessonText('diffLines', 'deselectFirstDescription'), unit(), {
      prepare: pair,
      completion: element(count(0)),
    }),
    s('select-again', lessonText('diffLines', 'selectAgainTitle'), lessonText('diffLines', 'selectAgainDescription'), unit(), {
      completion: element(selected()),
    }),
    s('clear', lessonText('diffLines', 'clearTitle'), lessonText('diffLines', 'clearDescription'), c('clear-line-selection'), {
      prepare: pair,
      completion: element(count(0)),
    }),
    s('range-start', lessonText('diffLines', 'rangeStartTitle'), lessonText('diffLines', 'rangeStartDescription'), unit(), { completion: element(selected()) }),
    s('range-select', lessonText('diffLines', 'rangeSelectTitle'), lessonText('diffLines', 'rangeSelectDescription'), unit(1), {
      prepare: pair,
      completion: element(two),
    }),
    s('range-result', lessonText('diffLines', 'rangeResultTitle'), lessonText('diffLines', 'rangeResultDescription'), count(2), { prepare: range }),
    s('clear-range', lessonText('diffLines', 'clearRangeTitle'), lessonText('diffLines', 'clearRangeDescription'), c('clear-line-selection'), {
      prepare: range,
      completion: element(count(0)),
    }),
    s('select-one', lessonText('diffLines', 'selectOneTitle'), lessonText('diffLines', 'selectOneDescription'), unit(), { completion: element(selected()) }),
    s('apply-selection', lessonText('diffLines', 'applySelectionTitle'), lessonText('diffLines', 'applySelectionDescription'), c('apply-line-selection'), {
      prepare: pair,
      completion: diffState('greeting'),
    }),
    s('remaining', lessonText('diffLines', 'remainingTitle'), lessonText('diffLines', 'remainingDescription'), count(0), { prepare: seed('greeting') }),
    s('close-working', lessonText('diffLines', 'closeWorkingTitle'), lessonText('diffLines', 'closeWorkingDescription'), c('close-file'), {
      prepare: seed('greeting'),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('open-index', lessonText('diffLines', 'openIndexTitle'), lessonText('diffLines', 'openIndexDescription'), row('staged'), {
      openView: undefined,
      prepare: seed('greeting'),
      completion: element(`${viewer}[data-source="staged"] ${unit()}`),
    }),
    s('index-pair', lessonText('diffLines', 'indexPairTitle'), lessonText('diffLines', 'indexPairDescription'), block(), {
      prepare: seed('greeting', 'staged'),
    }),
    s('select-index', lessonText('diffLines', 'selectIndexTitle'), lessonText('diffLines', 'selectIndexDescription'), unit(), {
      prepare: seed('greeting', 'staged'),
      completion: element(selected()),
    }),
    s(
      'unstage-selection',
      lessonText('diffLines', 'unstageSelectionTitle'),
      lessonText('diffLines', 'unstageSelectionDescription'),
      c('apply-line-selection'),
      { prepare: seed('greeting', 'staged', { click: [unit()] }), completion: diffState('head') },
    ),
    s('index-empty', lessonText('diffLines', 'indexEmptyTitle'), lessonText('diffLines', 'indexEmptyDescription'), '.diff-empty-state', {
      prepare: emptyIndex,
    }),
    s('close-index', lessonText('diffLines', 'closeIndexTitle'), lessonText('diffLines', 'closeIndexDescription'), c('close-file'), {
      prepare: emptyIndex,
      completion: { kind: 'absent', selector: viewer },
    }),
    s('finish', lessonText('diffLines', 'finishTitle'), lessonText('diffLines', 'finishDescription'), c('staging'), { openView: undefined }),
  ],
};
