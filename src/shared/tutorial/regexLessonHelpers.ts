import { sourceGreeting } from './demoSourceExamples';
import { expectedUiText } from './expectedUiText';
import type { TutorialText, TutorialCompletion, TutorialPreparationAction, TutorialStep } from './types';
import { forensicState, forensicResult, c, historyViewer } from './forensicLessonHelpers';
export { forensicStep as s, forensicRecipe, forensicResult as result, c, element, historyViewer as viewer } from './forensicLessonHelpers';
export const regexState = (count: number, empty = count === 0) => forensicState(count, empty, 'regex');
const patternText = (value: string | TutorialText): TutorialText => (typeof value === 'string' ? [value, value] : value);
export const regexValue = (selector: string, value: string | TutorialText): TutorialCompletion => ({
  kind: 'all',
  conditions: [
    { kind: 'value', selector, value: patternText(value) },
    { kind: 'element', selector: `${c('forensic-search')}[data-active="true"][data-search-mode="regex"]` },
  ],
});
export const invalidRegexAttempt: TutorialCompletion = {
  kind: 'feedback',
  trigger: c('forensic-run'),
  message: expectedUiText('common', 'generated.components.commit_graph.useforensicsearch.invalid_regex_pattern_please_fix_the_expression_1ce435a7'),
  error: true,
};
export function regexRecipe(
  options: { path?: string; pattern?: string | TutorialText; run?: number; diff?: number } = {},
): NonNullable<TutorialStep['prepare']> {
  const { path = 'src/app.ts', pattern = sourceGreeting, run, diff } = options;
  const actions: TutorialPreparationAction[] = [
    { collapse: c('inspector-toggle') },
    { fill: { selector: c('commit-search-mode'), value: ['forensic', 'forensic'] } },
    { waitFor: `${c('forensic-search')}[data-active="true"]` },
    { fill: { selector: c('forensic-kind'), value: ['regex', 'regex'] } },
    { fill: { selector: c('forensic-path'), value: [path, path] } },
    { fill: { selector: c('forensic-query'), value: patternText(pattern) } },
  ];
  let ready = regexState(0, false);
  if (run !== undefined) {
    actions.push({ click: c('forensic-run') }, { waitFor: regexState(run) });
    ready = regexState(run);
  }
  if (diff) {
    actions.push({ click: `${forensicResult(diff)} ${c('forensic-diff')}` });
    ready = `${historyViewer(diff, path)}[data-tab="diff"]`;
  }
  return { actions, ready };
}
