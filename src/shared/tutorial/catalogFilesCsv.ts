import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { formatStep as s, formatRecipe as recipe, formatViewer, formatValue, formatSaved, c, row, tab, editor, element } from './formatLessonHelpers';
const p = (options: Parameters<typeof recipe>[1] = {}) => recipe('csv', options);
const viewer = formatViewer('csv');
const cell = (value: string) => `.working-csv-editor [data-csv-cell="${value}"]`;
export const TUTORIAL_FILES_CSV: TutorialChapter = {
  id: 'formats-csv',
  section: 'repo',
  title: lessonText('filesCsv', 'formatsCsvTitle'),
  description: lessonText('filesCsv', 'formatsCsvDescription'),
  question: lessonText('filesCsv', 'formatsCsvQuestion'),
  keywords: tutorialKeywords(lessonText('filesCsv', 'formatsCsvKeywords')),
  steps: [
    s('overview', lessonText('filesCsv', 'overviewTitle'), lessonText('filesCsv', 'overviewDescription'), row('data'), { continue: false }),
    s('expand', lessonText('filesCsv', 'expandTitle'), lessonText('filesCsv', 'expandDescription'), row('data'), {
      completion: element(row('data/tasks.csv')),
    }),
    s('open', lessonText('filesCsv', 'openTitle'), lessonText('filesCsv', 'openDescription'), row('data/tasks.csv'), {
      prepare: { click: [row('data')] },
      completion: element(`${viewer}[data-tab="text"] ${editor}`),
    }),
    s('source', lessonText('filesCsv', 'sourceTitle'), lessonText('filesCsv', 'sourceDescription'), editor, { prepare: p() }),
    s('table-purpose', lessonText('filesCsv', 'tablePurposeTitle'), lessonText('filesCsv', 'tablePurposeDescription'), tab('table'), { prepare: p() }),
    s('open-table', lessonText('filesCsv', 'openTableTitle'), lessonText('filesCsv', 'openTableDescription'), tab('table'), {
      prepare: p(),
      completion: element(cell('0:1')),
    }),
    s('coordinates', lessonText('filesCsv', 'coordinatesTitle'), lessonText('filesCsv', 'coordinatesDescription'), '.working-csv-editor__scroller', {
      prepare: p({ tab: 'table' }),
    }),
    s('delimiter-purpose', lessonText('filesCsv', 'delimiterPurposeTitle'), lessonText('filesCsv', 'delimiterPurposeDescription'), c('csv-delimiter'), {
      prepare: p({ tab: 'table' }),
    }),
    s('wrong-delimiter', lessonText('filesCsv', 'wrongDelimiterTitle'), lessonText('filesCsv', 'wrongDelimiterDescription'), c('csv-delimiter'), {
      prepare: p({ tab: 'table' }),
      completion: { kind: 'value', selector: c('csv-delimiter'), value: [',', ','] },
    }),
    s(
      'delimiter-result',
      lessonText('filesCsv', 'delimiterResultTitle'),
      lessonText('filesCsv', 'delimiterResultDescription'),
      '.working-csv-editor__summary',
      { prepare: { ...p({ tab: 'table' }), fill: [{ selector: c('csv-delimiter'), value: [',', ','] }] } },
    ),
    s('restore-delimiter', lessonText('filesCsv', 'restoreDelimiterTitle'), lessonText('filesCsv', 'restoreDelimiterDescription'), c('csv-delimiter'), {
      prepare: { ...p({ tab: 'table' }), fill: [{ selector: c('csv-delimiter'), value: [',', ','] }] },
      completion: { kind: 'all', conditions: [{ kind: 'value', selector: c('csv-delimiter'), value: [';', ';'] }, element(cell('0:1'))] },
    }),
    s('cell-purpose', lessonText('filesCsv', 'cellPurposeTitle'), lessonText('filesCsv', 'cellPurposeDescription'), cell('1:1'), {
      prepare: p({ tab: 'table' }),
    }),
    s('edit-cell', lessonText('filesCsv', 'editCellTitle'), lessonText('filesCsv', 'editCellDescription'), cell('1:1'), {
      prepare: p({ tab: 'table' }),
      completion: { kind: 'value', selector: cell('1:1'), value: lessonText('filesCsv', 'value') },
    }),
    s('cell-draft', lessonText('filesCsv', 'cellDraftTitle'), lessonText('filesCsv', 'cellDraftDescription'), '.file-viewer-title', {
      prepare: p({ draft: 'csv-quoted', tab: 'table' }),
    }),
    s('inspect-text', lessonText('filesCsv', 'inspectTextTitle'), lessonText('filesCsv', 'inspectTextDescription'), tab('text'), {
      prepare: p({ draft: 'csv-quoted', tab: 'table' }),
      completion: formatValue('csv-quoted'),
    }),
    s('quoting', lessonText('filesCsv', 'quotingTitle'), lessonText('filesCsv', 'quotingDescription'), editor, { prepare: p({ draft: 'csv-quoted' }) }),
    s('back-table', lessonText('filesCsv', 'backTableTitle'), lessonText('filesCsv', 'backTableDescription'), tab('table'), {
      prepare: p({ draft: 'csv-quoted' }),
      completion: element(`${viewer}[data-tab="table"] ${cell('1:1')}`),
    }),
    s('save-cell', lessonText('filesCsv', 'saveCellTitle'), lessonText('filesCsv', 'saveCellDescription'), c('save-file'), {
      prepare: p({ draft: 'csv-quoted', tab: 'table' }),
      completion: formatSaved('csv', 'csv-quoted'),
    }),
    s('row-purpose', lessonText('filesCsv', 'rowPurposeTitle'), lessonText('filesCsv', 'rowPurposeDescription'), c('csv-add-row'), {
      prepare: p({ saved: 'csv-quoted', tab: 'table' }),
    }),
    s('add-row', lessonText('filesCsv', 'addRowTitle'), lessonText('filesCsv', 'addRowDescription'), c('csv-add-row'), {
      prepare: p({ saved: 'csv-quoted', tab: 'table' }),
      completion: element('.working-csv-editor [data-csv-row="3"]'),
    }),
    s('column-purpose', lessonText('filesCsv', 'columnPurposeTitle'), lessonText('filesCsv', 'columnPurposeDescription'), c('csv-add-column'), {
      prepare: p({ saved: 'csv-quoted', draft: 'csv-row', tab: 'table' }),
    }),
    s('add-column', lessonText('filesCsv', 'addColumnTitle'), lessonText('filesCsv', 'addColumnDescription'), c('csv-add-column'), {
      prepare: p({ saved: 'csv-quoted', draft: 'csv-row', tab: 'table' }),
      completion: element(cell('0:2')),
    }),
    s(
      'remove-column-purpose',
      lessonText('filesCsv', 'removeColumnPurposeTitle'),
      lessonText('filesCsv', 'removeColumnPurposeDescription'),
      c('csv-remove-column'),
      { prepare: p({ saved: 'csv-quoted', draft: 'csv-column', tab: 'table' }) },
    ),
    s('remove-column', lessonText('filesCsv', 'removeColumnTitle'), lessonText('filesCsv', 'removeColumnDescription'), c('csv-remove-column'), {
      prepare: p({ saved: 'csv-quoted', draft: 'csv-column', tab: 'table' }),
      completion: { kind: 'all', conditions: [{ kind: 'absent', selector: cell('0:2') }, element('.working-csv-editor [data-csv-row="3"]')] },
    }),
    s(
      'remove-row-purpose',
      lessonText('filesCsv', 'removeRowPurposeTitle'),
      lessonText('filesCsv', 'removeRowPurposeDescription'),
      '.working-csv-editor [data-csv-delete-row="3"]',
      { prepare: p({ saved: 'csv-quoted', draft: 'csv-row', tab: 'table' }) },
    ),
    s('remove-row', lessonText('filesCsv', 'removeRowTitle'), lessonText('filesCsv', 'removeRowDescription'), '.working-csv-editor [data-csv-delete-row="3"]', {
      prepare: p({ saved: 'csv-quoted', draft: 'csv-row', tab: 'table' }),
      completion: { kind: 'absent', selector: '.working-csv-editor [data-csv-row="3"]' },
    }),
    s(
      'delete-existing-purpose',
      lessonText('filesCsv', 'deleteExistingPurposeTitle'),
      lessonText('filesCsv', 'deleteExistingPurposeDescription'),
      '.working-csv-editor [data-csv-delete-row="2"]',
      { prepare: p({ saved: 'csv-quoted', tab: 'table' }) },
    ),
    s(
      'delete-existing',
      lessonText('filesCsv', 'deleteExistingTitle'),
      lessonText('filesCsv', 'deleteExistingDescription'),
      '.working-csv-editor [data-csv-delete-row="2"]',
      { prepare: p({ saved: 'csv-quoted', tab: 'table' }), completion: { kind: 'absent', selector: '.working-csv-editor [data-csv-row="2"]' } },
    ),
    s('check-final-text', lessonText('filesCsv', 'checkFinalTextTitle'), lessonText('filesCsv', 'checkFinalTextDescription'), tab('text'), {
      prepare: p({ saved: 'csv-quoted', draft: 'csv-removed', tab: 'table' }),
      completion: formatValue('csv-removed'),
    }),
    s('save-final', lessonText('filesCsv', 'saveFinalTitle'), lessonText('filesCsv', 'saveFinalDescription'), c('save-file'), {
      prepare: p({ saved: 'csv-quoted', draft: 'csv-removed' }),
      completion: formatSaved('csv', 'csv-removed'),
    }),
    s('open-diff', lessonText('filesCsv', 'openDiffTitle'), lessonText('filesCsv', 'openDiffDescription'), tab('diff'), {
      prepare: p({ saved: 'csv-removed' }),
      completion: element(`${viewer}[data-tab="diff"] .diff-content-scroll`),
    }),
    s('diff-result', lessonText('filesCsv', 'diffResultTitle'), lessonText('filesCsv', 'diffResultDescription'), '.diff-content-scroll', {
      prepare: p({ saved: 'csv-removed', tab: 'diff' }),
    }),
    s('close', lessonText('filesCsv', 'closeTitle'), lessonText('filesCsv', 'closeDescription'), c('close-file'), {
      prepare: p({ saved: 'csv-removed', tab: 'diff' }),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('finish', lessonText('filesCsv', 'finishTitle'), lessonText('filesCsv', 'finishDescription'), c('open-files'), {
      prepare: { edits: [{ path: 'data/tasks.csv', content: { example: 'file-formats', version: 'csv-removed' } }] },
    }),
  ],
};
