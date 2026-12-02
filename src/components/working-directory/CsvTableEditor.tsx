import React, { useMemo, useState } from 'react';
import { Columns, Minus, Plus, Rows, Trash2 } from 'lucide-react';
import { useI18n, type CatalogTranslateFn } from '@/i18n';
import { parseCsvDocument, serializeCsvDocument, type CsvDelimiter, type CsvDocument } from './csvDocument';
import '@/styles/working-directory-csv-editor.css';

type Props = {
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
};

const MAX_VISIBLE_ROWS = 500;
const MAX_VISIBLE_COLUMNS = 100;
const MAX_VISIBLE_CELLS = 5_000;

const columnLabel = (index: number): string => {
  let value = index + 1;
  let label = '';
  while (value > 0) {
    value -= 1;
    label = String.fromCharCode(65 + (value % 26)) + label;
    value = Math.floor(value / 26);
  }
  return label;
};

const parseForTable = (
  value: string,
  t: CatalogTranslateFn,
  delimiter?: CsvDelimiter,
): { document: CsvDocument; error: null } | { document: null; error: string } => {
  try {
    return { document: parseCsvDocument(value, delimiter, t), error: null };
  } catch (error: unknown) {
    return { document: null, error: error instanceof Error ? error.message : String(error) };
  }
};

export const CsvTableEditor: React.FC<Props> = ({ value, onChange, readOnly = false }) => {
  const { t, locale } = useI18n();
  const [delimiterOverride, setDelimiterOverride] = useState<CsvDelimiter | undefined>();
  const parsed = useMemo(() => parseForTable(value, t, delimiterOverride), [delimiterOverride, value, t]);
  if (!parsed.document) {
    return (
      <div className="working-csv-editor__error">
        <strong>{t('ui.csvTableEditor.csvCouldNotBeReadAsA')}</strong>
        <span>{parsed.error}</span>
        <small>{t('ui.csvTableEditor.openTheTextViewToCorrectThe')}</small>
      </div>
    );
  }

  const document = parsed.document;
  const columnCount = document.rows.reduce((maximum, row) => Math.max(maximum, row.length), 1);
  const visibleColumnCount = Math.min(columnCount, MAX_VISIBLE_COLUMNS);
  const cellLimitedRows = Math.max(1, Math.floor(MAX_VISIBLE_CELLS / visibleColumnCount));
  const visibleRowCount = Math.min(document.rows.length, MAX_VISIBLE_ROWS, cellLimitedRows);
  const rowsTruncated = visibleRowCount < document.rows.length;
  const columnsTruncated = visibleColumnCount < columnCount;
  const delimiterLabel = document.delimiter === '\t' ? t('ui.csvTableEditor.tab') : document.delimiter;

  const updateRows = (rows: string[][]) => {
    if (!readOnly) onChange(serializeCsvDocument({ ...document, rows }));
  };
  const updateCell = (rowIndex: number, columnIndex: number, cellValue: string) => {
    const rows = document.rows.map((row) => row.slice());
    while (rows[rowIndex].length <= columnIndex) rows[rowIndex].push('');
    rows[rowIndex][columnIndex] = cellValue;
    updateRows(rows);
  };
  const addRow = () => updateRows([...document.rows.map((row) => row.slice()), Array.from({ length: columnCount }, () => '')]);
  const removeRow = (rowIndex: number) => {
    const rows = document.rows.filter((_row, index) => index !== rowIndex).map((row) => row.slice());
    updateRows(rows.length > 0 ? rows : [['']]);
  };
  const addColumn = () => updateRows(document.rows.map((row) => [...row, ...Array.from({ length: Math.max(0, columnCount - row.length) + 1 }, () => '')]));
  const removeLastColumn = () => {
    if (columnCount <= 1) return;
    updateRows(document.rows.map((row) => row.slice(0, columnCount - 1)));
  };

  return (
    <div className="working-csv-editor">
      <div className="working-csv-editor__toolbar">
        <span className="working-csv-editor__summary">
          {t('ui.counts.rows', { count: document.rows.length, value: document.rows.length.toLocaleString(locale) })} ·{' '}
          {t('ui.counts.columns', { count: columnCount, value: columnCount.toLocaleString(locale) })} · {t('ui.csvTableEditor.delimiter')}:
        </span>
        <select
          data-tutorial="csv-delimiter"
          aria-label={t('ui.csvTableEditor.csvDelimiter')}
          value={document.delimiter}
          onChange={(event) => setDelimiterOverride(event.target.value as CsvDelimiter)}
        >
          <option value=",">{t('ui.csvTableEditor.comma')}</option>
          <option value=";">{t('ui.csvTableEditor.semicolon')}</option>
          <option value={'\t'}>{t('ui.csvTableEditor.tab2')}</option>
        </select>
        <code className="working-csv-editor__delimiter-preview">{delimiterLabel}</code>
        <button type="button" data-tutorial="csv-add-row" onClick={addRow} disabled={readOnly}>
          <Rows size={14} />
          <Plus size={11} />
          {t('ui.csvTableEditor.row')}
        </button>
        <button type="button" data-tutorial="csv-add-column" onClick={addColumn} disabled={readOnly}>
          <Columns size={14} />
          <Plus size={11} />
          {t('ui.csvTableEditor.column')}
        </button>
        <button type="button" data-tutorial="csv-remove-column" onClick={removeLastColumn} disabled={readOnly || columnCount <= 1}>
          <Columns size={14} />
          <Minus size={11} />
          {t('ui.csvTableEditor.lastColumn')}
        </button>
      </div>
      {(rowsTruncated || columnsTruncated) && (
        <div className="working-csv-editor__notice">
          {t('ui.csvTableEditor.forResponsiveRenderingOnlyTheFirstVisibleRowCount', {
            visibleRowCount: visibleRowCount.toLocaleString(locale),
            visibleColumnCount: visibleColumnCount.toLocaleString(locale),
          })}
        </div>
      )}
      <div className="working-csv-editor__scroller">
        <table aria-label={readOnly ? t('ui.csvTableEditor.readOnlyCsvTable') : t('ui.csvTableEditor.editableCsvTable')}>
          <thead>
            <tr>
              <th aria-label={t('ui.csvTableEditor.rowNumber')}>#</th>
              {Array.from({ length: visibleColumnCount }, (_, columnIndex) => (
                <th key={columnIndex}>{columnLabel(columnIndex)}</th>
              ))}
              <th aria-label={t('ui.csvTableEditor.rowActions')} />
            </tr>
          </thead>
          <tbody>
            {document.rows.slice(0, visibleRowCount).map((row, rowIndex) => (
              <tr key={rowIndex} data-csv-row={rowIndex}>
                <th scope="row">{rowIndex + 1}</th>
                {Array.from({ length: visibleColumnCount }, (_, columnIndex) => (
                  <td key={columnIndex}>
                    <input
                      data-csv-cell={`${rowIndex}:${columnIndex}`}
                      readOnly={readOnly}
                      value={row[columnIndex] ?? ''}
                      aria-label={t('ui.csvTableEditor.rowValueColumnColumnLabel', { value: rowIndex + 1, columnLabel: columnLabel(columnIndex) })}
                      onChange={(event) => updateCell(rowIndex, columnIndex, event.target.value)}
                    />
                  </td>
                ))}
                <td>
                  <button
                    type="button"
                    className="working-csv-editor__delete-row"
                    data-csv-delete-row={rowIndex}
                    aria-label={t('ui.csvTableEditor.deleteRowValue', { value: rowIndex + 1 })}
                    onClick={() => removeRow(rowIndex)}
                    disabled={readOnly}
                  >
                    <Trash2 size={13} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
