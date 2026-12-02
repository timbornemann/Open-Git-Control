import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter } from './types';
import {
  hashStep as s,
  hashRecipe as p,
  hashDialog,
  hashRow,
  hashShown,
  hashCopied,
  hashSaved,
  metric,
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
  confirmDialog,
} from './hashLessonHelpers';
const secondary = dialog + ' [data-dialog-action="secondary"]';
export const TUTORIAL_HASHES_FILE: TutorialChapter = {
  id: 'hashes-file',
  section: 'repo',
  title: lessonText('hashesFile', 'hashesFileTitle'),
  description: lessonText('hashesFile', 'hashesFileDescription'),
  question: lessonText('hashesFile', 'hashesFileQuestion'),
  keywords: tutorialKeywords(lessonText('hashesFile', 'hashesFileKeywords')),
  steps: [
    s('overview', lessonText('hashesFile', 'overviewTitle'), lessonText('hashesFile', 'overviewDescription'), row(), { continue: false }),
    s('open', lessonText('hashesFile', 'openTitle'), lessonText('hashesFile', 'openDescription'), row(), { completion: element(`${viewer} ${editor}`) }),
    s('bytes', lessonText('hashesFile', 'bytesTitle'), lessonText('hashesFile', 'bytesDescription'), metric('bytes'), { prepare: p() }),
    s('characters', lessonText('hashesFile', 'charactersTitle'), lessonText('hashesFile', 'charactersDescription'), metric('characters'), { prepare: p() }),
    s('words', lessonText('hashesFile', 'wordsTitle'), lessonText('hashesFile', 'wordsDescription'), metric('words'), { prepare: p() }),
    s('lines', lessonText('hashesFile', 'linesTitle'), lessonText('hashesFile', 'linesDescription'), metric('lines'), { prepare: p() }),
    s('format', lessonText('hashesFile', 'formatTitle'), lessonText('hashesFile', 'formatDescription'), metric('encoding'), { prepare: p() }),
    s('modified', lessonText('hashesFile', 'modifiedTitle'), lessonText('hashesFile', 'modifiedDescription'), metric('modified'), { prepare: p() }),
    s('menu', lessonText('hashesFile', 'menuTitle'), lessonText('hashesFile', 'menuDescription'), c('file-tools'), {
      prepare: p(),
      completion: element(toolGroup('hashes')),
    }),
    s('group', lessonText('hashesFile', 'groupTitle'), lessonText('hashesFile', 'groupDescription'), toolGroup('hashes'), {
      prepare: p('hash-base', { menu: true }),
      completion: element(tool('show-hashes')),
    }),
    s('show', lessonText('hashesFile', 'showTitle'), lessonText('hashesFile', 'showDescription'), tool('show-hashes'), {
      prepare: p('hash-base', { group: 'hashes' }),
      completion: hashShown('base'),
    }),
    s('sha256', lessonText('hashesFile', 'sha256Title'), lessonText('hashesFile', 'sha256Description'), hashRow('sha256'), { prepare: hashDialog() }),
    s('sha1', lessonText('hashesFile', 'sha1Title'), lessonText('hashesFile', 'sha1Description'), hashRow('sha1'), { prepare: hashDialog() }),
    s('md5', lessonText('hashesFile', 'md5Title'), lessonText('hashesFile', 'md5Description'), hashRow('md5'), { prepare: hashDialog() }),
    s('close-hashes', lessonText('hashesFile', 'closeHashesTitle'), lessonText('hashesFile', 'closeHashesDescription'), confirmDialog, {
      prepare: hashDialog(),
      completion: { kind: 'absent', selector: dialog },
    }),
    s('copy-sha256-menu', lessonText('hashesFile', 'copySha256MenuTitle'), lessonText('hashesFile', 'copySha256MenuDescription'), c('file-tools'), {
      prepare: p(),
      completion: element(toolGroup('hashes')),
    }),
    s('copy-sha256-group', lessonText('hashesFile', 'copySha256GroupTitle'), lessonText('hashesFile', 'copySha256GroupDescription'), toolGroup('hashes'), {
      prepare: p('hash-base', { menu: true }),
      completion: element(tool('copy-sha256')),
    }),
    s('copy-sha256', lessonText('hashesFile', 'copySha256Title'), lessonText('hashesFile', 'copySha256Description'), tool('copy-sha256'), {
      prepare: p('hash-base', { group: 'hashes' }),
      completion: hashCopied('copy-sha256', 'base', 'sha256'),
    }),
    s('copy-sha1-menu', lessonText('hashesFile', 'copySha1MenuTitle'), lessonText('hashesFile', 'copySha1MenuDescription'), c('file-tools'), {
      prepare: p(),
      completion: element(toolGroup('hashes')),
    }),
    s('copy-sha1-group', lessonText('hashesFile', 'copySha1GroupTitle'), lessonText('hashesFile', 'copySha1GroupDescription'), toolGroup('hashes'), {
      prepare: p('hash-base', { menu: true }),
      completion: element(tool('copy-sha1')),
    }),
    s('copy-sha1', lessonText('hashesFile', 'copySha1Title'), lessonText('hashesFile', 'copySha1Description'), tool('copy-sha1'), {
      prepare: p('hash-base', { group: 'hashes' }),
      completion: hashCopied('copy-sha1', 'base', 'sha1'),
    }),
    s('copy-md5-menu', lessonText('hashesFile', 'copyMd5MenuTitle'), lessonText('hashesFile', 'copyMd5MenuDescription'), c('file-tools'), {
      prepare: p(),
      completion: element(toolGroup('hashes')),
    }),
    s('copy-md5-group', lessonText('hashesFile', 'copyMd5GroupTitle'), lessonText('hashesFile', 'copyMd5GroupDescription'), toolGroup('hashes'), {
      prepare: p('hash-base', { menu: true }),
      completion: element(tool('copy-md5')),
    }),
    s('copy-md5', lessonText('hashesFile', 'copyMd5Title'), lessonText('hashesFile', 'copyMd5Description'), tool('copy-md5'), {
      prepare: p('hash-base', { group: 'hashes' }),
      completion: hashCopied('copy-md5', 'base', 'md5'),
    }),
    s('copy-all-hashes-menu', lessonText('hashesFile', 'copyAllHashesMenuTitle'), lessonText('hashesFile', 'copyAllHashesMenuDescription'), c('file-tools'), {
      prepare: p(),
      completion: element(toolGroup('hashes')),
    }),
    s(
      'copy-all-hashes-group',
      lessonText('hashesFile', 'copyAllHashesGroupTitle'),
      lessonText('hashesFile', 'copyAllHashesGroupDescription'),
      toolGroup('hashes'),
      { prepare: p('hash-base', { menu: true }), completion: element(tool('copy-all-hashes')) },
    ),
    s('copy-all-hashes', lessonText('hashesFile', 'copyAllHashesTitle'), lessonText('hashesFile', 'copyAllHashesDescription'), tool('copy-all-hashes'), {
      prepare: p('hash-base', { group: 'hashes' }),
      completion: hashCopied('copy-all-hashes', 'base', 'all'),
    }),
    s('edit-purpose', lessonText('hashesFile', 'editPurposeTitle'), lessonText('hashesFile', 'editPurposeDescription'), editor, { prepare: p() }),
    s('edit', lessonText('hashesFile', 'editTitle'), lessonText('hashesFile', 'editDescription'), editor, {
      prepare: p(),
      completion: toolValue('hash-edited'),
    }),
    s('draft-menu', lessonText('hashesFile', 'draftMenuTitle'), lessonText('hashesFile', 'draftMenuDescription'), c('file-tools'), {
      prepare: p('hash-base', { draft: 'hash-edited' }),
      completion: element(toolGroup('hashes')),
    }),
    s('draft-group', lessonText('hashesFile', 'draftGroupTitle'), lessonText('hashesFile', 'draftGroupDescription'), toolGroup('hashes'), {
      prepare: p('hash-base', { draft: 'hash-edited', menu: true }),
      completion: element(tool('show-hashes')),
    }),
    s('draft-show', lessonText('hashesFile', 'draftShowTitle'), lessonText('hashesFile', 'draftShowDescription'), tool('show-hashes'), {
      prepare: p('hash-base', { draft: 'hash-edited', group: 'hashes' }),
      completion: hashShown('base'),
    }),
    s('draft-meaning', lessonText('hashesFile', 'draftMeaningTitle'), lessonText('hashesFile', 'draftMeaningDescription'), '.dialog-impact', {
      prepare: hashDialog('hash-base', 'hash-edited'),
    }),
    s('dialog-copy', lessonText('hashesFile', 'dialogCopyTitle'), lessonText('hashesFile', 'dialogCopyDescription'), secondary, {
      prepare: hashDialog('hash-base', 'hash-edited'),
      completion: hashCopied('dialog-all', 'base', 'all', secondary),
    }),
    s('draft-close', lessonText('hashesFile', 'draftCloseTitle'), lessonText('hashesFile', 'draftCloseDescription'), editor, {
      prepare: p('hash-base', { draft: 'hash-edited' }),
    }),
    s('save', lessonText('hashesFile', 'saveTitle'), lessonText('hashesFile', 'saveDescription'), c('save-file'), {
      prepare: p('hash-base', { draft: 'hash-edited' }),
      completion: hashSaved('hash-edited'),
    }),
    s('saved-menu', lessonText('hashesFile', 'savedMenuTitle'), lessonText('hashesFile', 'savedMenuDescription'), c('file-tools'), {
      prepare: p('hash-edited'),
      completion: element(toolGroup('hashes')),
    }),
    s('saved-group', lessonText('hashesFile', 'savedGroupTitle'), lessonText('hashesFile', 'savedGroupDescription'), toolGroup('hashes'), {
      prepare: p('hash-edited', { menu: true }),
      completion: element(tool('show-hashes')),
    }),
    s('saved-show', lessonText('hashesFile', 'savedShowTitle'), lessonText('hashesFile', 'savedShowDescription'), tool('show-hashes'), {
      prepare: p('hash-edited', { group: 'hashes' }),
      completion: hashShown('edited'),
    }),
    s('changed', lessonText('hashesFile', 'changedTitle'), lessonText('hashesFile', 'changedDescription'), hashRow('sha256'), {
      prepare: hashDialog('hash-edited'),
    }),
    s('saved-close', lessonText('hashesFile', 'savedCloseTitle'), lessonText('hashesFile', 'savedCloseDescription'), confirmDialog, {
      prepare: hashDialog('hash-edited'),
      completion: { kind: 'absent', selector: dialog },
    }),
    s('close', lessonText('hashesFile', 'closeTitle'), lessonText('hashesFile', 'closeDescription'), c('close-file'), {
      prepare: p('hash-edited'),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('finish', lessonText('hashesFile', 'finishTitle'), lessonText('hashesFile', 'finishDescription'), c('open-files'), {
      prepare: { edits: [{ path: 'README.md', content: toolContent('hash-edited') }] },
    }),
  ].flatMap(withTextViewSteps({ open: 'README.md' })),
};
