import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter, TutorialCompletion, ToolExample } from './types';
import {
  textStep as s,
  textRecipe as p,
  textSaved,
  affixDialog,
  compactDialog,
  affixField,
  toolValue,
  toolContent,
  tool,
  toolGroup,
  c,
  row,
  viewer,
  editor,
  element,
  dialog,
  cancelDialog,
  confirmDialog,
} from './textLessonHelpers';
const closedWith = (version: ToolExample): TutorialCompletion => ({ kind: 'all', conditions: [toolValue(version), { kind: 'absent', selector: dialog }] });
export const TUTORIAL_TEXT_AFFIXES: TutorialChapter = {
  id: 'text-affixes',
  section: 'repo',
  title: lessonText('textAffixes', 'textAffixesTitle'),
  description: lessonText('textAffixes', 'textAffixesDescription'),
  question: lessonText('textAffixes', 'textAffixesQuestion'),
  keywords: tutorialKeywords(lessonText('textAffixes', 'textAffixesKeywords')),
  steps: [
    s('overview', lessonText('textAffixes', 'overviewTitle'), lessonText('textAffixes', 'overviewDescription'), row(), { continue: false }),
    s('open', lessonText('textAffixes', 'openTitle'), lessonText('textAffixes', 'openDescription'), row(), { completion: element(`${viewer} ${editor}`) }),
    s('purpose', lessonText('textAffixes', 'purposeTitle'), lessonText('textAffixes', 'purposeDescription'), c('file-tools'), { prepare: p() }),
    s('menu', lessonText('textAffixes', 'menuTitle'), lessonText('textAffixes', 'menuDescription'), c('file-tools'), {
      prepare: p(),
      completion: element(toolGroup('lines')),
    }),
    s('group', lessonText('textAffixes', 'groupTitle'), lessonText('textAffixes', 'groupDescription'), toolGroup('lines'), {
      prepare: p('affix-base', { menu: true }),
      completion: element(tool('affixes')),
    }),
    s('request', lessonText('textAffixes', 'requestTitle'), lessonText('textAffixes', 'requestDescription'), tool('affixes'), {
      prepare: p('affix-base', { group: 'lines' }),
      completion: element(dialog),
    }),
    s('dialog', lessonText('textAffixes', 'dialogTitle'), lessonText('textAffixes', 'dialogDescription'), dialog, { prepare: affixDialog() }),
    s('cancel', lessonText('textAffixes', 'cancelTitle'), lessonText('textAffixes', 'cancelDescription'), cancelDialog, {
      prepare: affixDialog(),
      completion: closedWith('affix-base'),
    }),
    s('menu-again', lessonText('textAffixes', 'menuAgainTitle'), lessonText('textAffixes', 'menuAgainDescription'), c('file-tools'), {
      prepare: p(),
      completion: element(toolGroup('lines')),
    }),
    s('group-again', lessonText('textAffixes', 'groupAgainTitle'), lessonText('textAffixes', 'groupAgainDescription'), toolGroup('lines'), {
      prepare: p('affix-base', { menu: true }),
      completion: element(tool('affixes')),
    }),
    s('request-again', lessonText('textAffixes', 'requestAgainTitle'), lessonText('textAffixes', 'requestAgainDescription'), tool('affixes'), {
      prepare: p('affix-base', { group: 'lines' }),
      completion: element(dialog),
    }),
    s('prefix-purpose', lessonText('textAffixes', 'prefixPurposeTitle'), lessonText('textAffixes', 'prefixPurposeDescription'), affixField('prefix'), {
      prepare: affixDialog(),
    }),
    s('prefix', lessonText('textAffixes', 'prefixTitle'), lessonText('textAffixes', 'prefixDescription'), affixField('prefix'), {
      prepare: affixDialog(),
      completion: { kind: 'value', selector: affixField('prefix'), value: ['> ', '> '] },
    }),
    s('suffix-purpose', lessonText('textAffixes', 'suffixPurposeTitle'), lessonText('textAffixes', 'suffixPurposeDescription'), affixField('suffix'), {
      prepare: affixDialog('affix-base', '> '),
    }),
    s('suffix', lessonText('textAffixes', 'suffixTitle'), lessonText('textAffixes', 'suffixDescription'), affixField('suffix'), {
      prepare: affixDialog('affix-base', '> '),
      completion: { kind: 'value', selector: affixField('suffix'), value: [' !', ' !'] },
    }),
    s('apply-purpose', lessonText('textAffixes', 'applyPurposeTitle'), lessonText('textAffixes', 'applyPurposeDescription'), confirmDialog, {
      prepare: affixDialog('affix-base', '> ', ' !'),
    }),
    s('apply', lessonText('textAffixes', 'applyTitle'), lessonText('textAffixes', 'applyDescription'), confirmDialog, {
      prepare: affixDialog('affix-base', '> ', ' !'),
      completion: closedWith('affixed'),
    }),
    s('draft', lessonText('textAffixes', 'draftTitle'), lessonText('textAffixes', 'draftDescription'), editor, {
      prepare: p('affix-base', { draft: 'affixed' }),
    }),
    s('save-affixes', lessonText('textAffixes', 'saveAffixesTitle'), lessonText('textAffixes', 'saveAffixesDescription'), c('save-file'), {
      prepare: p('affix-base', { draft: 'affixed' }),
      completion: textSaved('affixed'),
    }),
    s('compact-purpose', lessonText('textAffixes', 'compactPurposeTitle'), lessonText('textAffixes', 'compactPurposeDescription'), c('file-tools'), {
      prepare: p('affixed'),
    }),
    s('compact-menu', lessonText('textAffixes', 'compactMenuTitle'), lessonText('textAffixes', 'compactMenuDescription'), c('file-tools'), {
      prepare: p('affixed'),
      completion: element(toolGroup('lines')),
    }),
    s('compact-group', lessonText('textAffixes', 'compactGroupTitle'), lessonText('textAffixes', 'compactGroupDescription'), toolGroup('lines'), {
      prepare: p('affixed', { menu: true }),
      completion: element(tool('compact')),
    }),
    s('compact-request', lessonText('textAffixes', 'compactRequestTitle'), lessonText('textAffixes', 'compactRequestDescription'), tool('compact'), {
      prepare: p('affixed', { group: 'lines' }),
      completion: element(dialog),
    }),
    s('compact-impact', lessonText('textAffixes', 'compactImpactTitle'), lessonText('textAffixes', 'compactImpactDescription'), dialog, {
      prepare: compactDialog(),
    }),
    s('compact-cancel', lessonText('textAffixes', 'compactCancelTitle'), lessonText('textAffixes', 'compactCancelDescription'), cancelDialog, {
      prepare: compactDialog(),
      completion: closedWith('affixed'),
    }),
    s('compact-menu-again', lessonText('textAffixes', 'compactMenuAgainTitle'), lessonText('textAffixes', 'compactMenuAgainDescription'), c('file-tools'), {
      prepare: p('affixed'),
      completion: element(toolGroup('lines')),
    }),
    s(
      'compact-group-again',
      lessonText('textAffixes', 'compactGroupAgainTitle'),
      lessonText('textAffixes', 'compactGroupAgainDescription'),
      toolGroup('lines'),
      {
        prepare: p('affixed', { menu: true }),
        completion: element(tool('compact')),
      },
    ),
    s(
      'compact-request-again',
      lessonText('textAffixes', 'compactRequestAgainTitle'),
      lessonText('textAffixes', 'compactRequestAgainDescription'),
      tool('compact'),
      { prepare: p('affixed', { group: 'lines' }), completion: element(dialog) },
    ),
    s('compact-apply', lessonText('textAffixes', 'compactApplyTitle'), lessonText('textAffixes', 'compactApplyDescription'), confirmDialog, {
      prepare: compactDialog(),
      completion: closedWith('compacted'),
    }),
    s('compact-result', lessonText('textAffixes', 'compactResultTitle'), lessonText('textAffixes', 'compactResultDescription'), editor, {
      prepare: p('affixed', { draft: 'compacted' }),
    }),
    s('save-compact', lessonText('textAffixes', 'saveCompactTitle'), lessonText('textAffixes', 'saveCompactDescription'), c('save-file'), {
      prepare: p('affixed', { draft: 'compacted' }),
      completion: textSaved('compacted'),
    }),
    s('close', lessonText('textAffixes', 'closeTitle'), lessonText('textAffixes', 'closeDescription'), c('close-file'), {
      prepare: p('compacted'),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('finish', lessonText('textAffixes', 'finishTitle'), lessonText('textAffixes', 'finishDescription'), c('open-files'), {
      prepare: { edits: [{ path: 'README.md', content: toolContent('compacted') }] },
    }),
  ].flatMap(withTextViewSteps({ open: 'README.md' })),
};
