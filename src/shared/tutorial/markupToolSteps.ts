import { lessonText } from './messages';
import type { MarkupExample, TutorialStep, TutorialText } from './types';
import {
  markupStep as s,
  markupRecipe as p,
  markupContent as content,
  markupViewer as viewer,
  markupPath as path,
  markupValue as value,
  markupSaved as saved,
  markupState as state,
  markupMenu as menu,
  markupFailure as failure,
  markupDiscard as discard,
  type MarkupKind,
  c,
  row,
  tab,
  editor,
  element,
  tool,
  dialog,
  confirmDialog,
} from './markupLessonHelpers';

export type MarkupLessonCopy = {
  kind: MarkupKind;
  source: MarkupExample;
  formatted: MarkupExample;
  minified: MarkupExample;
  invalid: MarkupExample;
  overview: TutorialText;
  structure: TutorialText;
  format: TutorialText;
  preserved: TutorialText;
  minify: TutorialText;
  comments: TutorialText;
  whitespace: TutorialText;
  invalidInput: TutorialText;
  error: TutorialText;
};
export function markupToolSteps(copy: MarkupLessonCopy): readonly TutorialStep[] {
  const { kind, source, formatted, minified, invalid } = copy;
  const file = path(kind),
    frame = viewer(kind);
  const recipe = (version: MarkupExample, options: Parameters<typeof p>[2] = {}) => p(kind, version, options);
  return [
    s('tree', lessonText('markupToolSteps', 'treeTitle', { group: kind.toUpperCase() }), copy.overview, c('open-files')),
    s('open', lessonText('markupToolSteps', 'openTitle', { file }), lessonText('markupToolSteps', 'openDescription', { file }), row(file), {
      completion: element(frame + '[data-tab="text"]'),
    }),
    s('structure', lessonText('markupToolSteps', 'structureTitle'), copy.structure, editor, { prepare: recipe(source) }),
    s('format-purpose', lessonText('markupToolSteps', 'formatPurposeTitle'), copy.format, editor, { prepare: recipe(source) }),
    ...menu(kind, 'format', source),
    s('format', lessonText('markupToolSteps', 'formatTitle'), lessonText('markupToolSteps', 'formatDescription'), tool('markup-format'), {
      prepare: recipe(source, { group: true }),
      completion: value(formatted),
    }),
    s('formatted', lessonText('markupToolSteps', 'formattedTitle'), copy.format, editor, { prepare: recipe(source, { draft: formatted }) }),
    s('preserved', lessonText('markupToolSteps', 'preservedTitle'), copy.preserved, editor, {
      prepare: recipe(source, { draft: formatted }),
    }),
    s('save-formatted', lessonText('markupToolSteps', 'saveFormattedTitle'), lessonText('markupToolSteps', 'saveFormattedDescription'), c('save-file'), {
      prepare: recipe(source, { draft: formatted }),
      completion: saved(kind, formatted),
    }),
    s('open-diff', lessonText('markupToolSteps', 'openDiffTitle'), lessonText('markupToolSteps', 'openDiffDescription'), tab('diff'), {
      prepare: recipe(formatted),
      completion: element(frame + '[data-tab="diff"] .file-viewer-diff'),
    }),
    s('read-diff', lessonText('markupToolSteps', 'readDiffTitle'), lessonText('markupToolSteps', 'readDiffDescription'), frame + ' .file-viewer-diff', {
      prepare: recipe(formatted, { tab: 'diff' }),
    }),
    s('text', lessonText('markupToolSteps', 'textTitle'), lessonText('markupToolSteps', 'textDescription'), tab('text'), {
      prepare: recipe(formatted, { tab: 'diff' }),
      completion: element(frame + '[data-tab="text"] ' + editor),
    }),
    s('minify-purpose', lessonText('markupToolSteps', 'minifyPurposeTitle'), copy.minify, editor, {
      prepare: recipe(formatted),
    }),
    ...menu(kind, 'minify', formatted),
    s('minify', lessonText('markupToolSteps', 'minifyTitle'), lessonText('markupToolSteps', 'minifyDescription'), tool('markup-minify'), {
      prepare: recipe(formatted, { group: true }),
      completion: value(minified),
    }),
    s('comments', lessonText('markupToolSteps', 'commentsTitle'), copy.comments, editor, { prepare: recipe(formatted, { draft: minified }) }),
    s('whitespace', lessonText('markupToolSteps', 'whitespaceTitle'), copy.whitespace, editor, {
      prepare: recipe(formatted, { draft: minified }),
    }),
    s(
      'save-minified',
      lessonText('markupToolSteps', 'saveMinifiedTitle'),
      kind === 'xml'
        ? lessonText('markupToolSteps', 'saveMinifiedDescription')
        : lessonText('markupToolSteps', 'saveMinifiedDescriptionClickSaveWorkingFileTheRemovedComment'),
      c('save-file'),
      { prepare: recipe(formatted, { draft: minified }), completion: saved(kind, minified) },
    ),
    ...(kind === 'html'
      ? [
          s('preview', lessonText('markupToolSteps', 'previewTitle'), lessonText('markupToolSteps', 'previewDescription'), tab('preview'), {
            prepare: recipe(minified),
            completion: element(frame + '[data-tab="preview"] iframe'),
          }),
          s(
            'preview-result',
            lessonText('markupToolSteps', 'previewResultTitle'),
            lessonText('markupToolSteps', 'previewResultDescription'),
            frame + ' iframe',
            { prepare: recipe(minified, { tab: 'preview' }) },
          ),
          s('back-text', lessonText('markupToolSteps', 'backTextTitle'), lessonText('markupToolSteps', 'backTextDescription'), tab('text'), {
            prepare: recipe(minified, { tab: 'preview' }),
            completion: element(frame + '[data-tab="text"] ' + editor),
          }),
        ]
      : []),
    s('error-purpose', lessonText('markupToolSteps', 'errorPurposeTitle'), lessonText('markupToolSteps', 'errorPurposeDescription'), editor, {
      prepare: recipe(minified),
    }),
    s('invalid', lessonText('markupToolSteps', 'invalidTitle'), copy.invalidInput, editor, {
      prepare: recipe(minified),
      completion: value(invalid),
    }),
    ...menu(kind, 'format-error', minified, invalid),
    s('format-error', lessonText('markupToolSteps', 'formatErrorTitle'), lessonText('markupToolSteps', 'formatErrorDescription'), tool('markup-format'), {
      prepare: recipe(minified, { draft: invalid, group: true }),
      completion: failure(kind, 'markup-format', minified),
    }),
    s('read-error', lessonText('markupToolSteps', 'readErrorTitle'), copy.error, editor, { prepare: recipe(minified, { draft: invalid }) }),
    ...menu(kind, 'minify-error', minified, invalid),
    s('minify-error', lessonText('markupToolSteps', 'minifyErrorTitle'), lessonText('markupToolSteps', 'minifyErrorDescription'), tool('markup-minify'), {
      prepare: recipe(minified, { draft: invalid, group: true }),
      completion: failure(kind, 'markup-minify', minified),
    }),
    s('request-close', lessonText('markupToolSteps', 'requestCloseTitle'), lessonText('markupToolSteps', 'requestCloseDescription'), c('close-file'), {
      prepare: recipe(minified, { draft: invalid }),
      completion: element(dialog),
    }),
    s('close-dialog', lessonText('markupToolSteps', 'closeDialogTitle'), lessonText('markupToolSteps', 'closeDialogDescription'), dialog, {
      prepare: discard(kind, minified),
    }),
    s('discard', lessonText('markupToolSteps', 'discardTitle'), lessonText('markupToolSteps', 'discardDescription'), confirmDialog, {
      prepare: discard(kind, minified),
      completion: { kind: 'all', conditions: [{ kind: 'absent', selector: frame }, state(kind, minified)] },
    }),
    s('reopen', lessonText('markupToolSteps', 'reopenTitle'), lessonText('markupToolSteps', 'reopenDescription', { file }), row(file), {
      prepare: { edits: [{ path: file, content: content(minified) }] },
      completion: { kind: 'all', conditions: [element(frame), value(minified)] },
    }),
    s('close', lessonText('markupToolSteps', 'closeTitle', { file }), lessonText('markupToolSteps', 'closeDescription'), c('close-file'), {
      prepare: recipe(minified),
      completion: { kind: 'absent', selector: frame },
    }),
    s(
      'finish',
      lessonText('markupToolSteps', 'finishTitle', { group: kind.toUpperCase() }),
      lessonText('markupToolSteps', 'finishDescription'),
      c('open-files'),
      { prepare: { edits: [{ path: file, content: content(minified) }] } },
    ),
  ];
}
