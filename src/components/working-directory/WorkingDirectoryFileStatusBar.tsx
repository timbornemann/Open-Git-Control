import { useI18n, type CatalogTranslateFn } from '@/i18n';
import React from 'react';
import type { TextFileEncodingDto } from '@/shared/ipc/contracts/git';
import { applyLineEnding, type LineEnding } from '@/utils/lineEndings';
import { getTextMetrics } from './textContentTransforms';

type Props = {
  text: string;
  encoding: TextFileEncodingDto;
  lineEnding: LineEnding;
  modifiedAt?: string;
  t: CatalogTranslateFn;
};

const ENCODING_LABELS: Record<TextFileEncodingDto, string> = {
  utf8: 'UTF-8',
  'utf8-bom': 'UTF-8 BOM',
  utf16le: 'UTF-16 LE',
  utf16be: 'UTF-16 BE',
  latin1: 'Latin-1',
};

const formatBytes = (bytes: number, locale: string, t: CatalogTranslateFn): string => {
  if (bytes < 1024) return t('native.byteSize.B', { value: bytes.toLocaleString(locale) });
  const units = ['KB', 'MB', 'GB'];
  let value = bytes;
  let index = -1;
  do {
    value /= 1024;
    index += 1;
  } while (value >= 1024 && index < units.length - 1);
  return t('native.byteSize.' + units[index], { value: value.toLocaleString(locale, { maximumFractionDigits: 1 }) });
};

const formatDate = (value: string, locale: string): string => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(date);
};

export const getEncodedTextByteLength = (text: string, encoding: TextFileEncodingDto, lineEnding: LineEnding): number => {
  const encodedText = applyLineEnding(text, lineEnding);
  if (encoding === 'utf16le' || encoding === 'utf16be') return encodedText.length * 2 + 2;
  if (encoding === 'latin1') return encodedText.length;
  return new TextEncoder().encode(encodedText).length + (encoding === 'utf8-bom' ? 3 : 0);
};

export const WorkingDirectoryFileStatusBar: React.FC<Props> = ({ text, encoding, lineEnding, modifiedAt, t }) => {
  const { locale } = useI18n();
  const metrics = getTextMetrics(text);
  const bytes = getEncodedTextByteLength(text, encoding, lineEnding);
  return (
    <div className="working-file-viewer__status" aria-label={t('ui.workingDirectoryFileStatusBar.fileInformation')}>
      <span data-file-metric="bytes" title={t('ui.workingDirectoryFileStatusBar.sizeOfTheCurrentEditorContent')}>
        {formatBytes(bytes, locale, t)}
      </span>
      <span data-file-metric="characters">{t('ui.counts.characters', { count: metrics.characters, value: metrics.characters.toLocaleString(locale) })}</span>
      <span data-file-metric="words">{t('ui.counts.words', { count: metrics.words, value: metrics.words.toLocaleString(locale) })}</span>
      <span data-file-metric="lines">{t('ui.counts.lines', { count: metrics.lines, value: metrics.lines.toLocaleString(locale) })}</span>
      <span data-file-metric="encoding">{ENCODING_LABELS[encoding]}</span>
      <span data-file-metric="line-ending">{lineEnding === '\r\n' ? 'CRLF' : 'LF'}</span>
      {modifiedAt && (
        <span data-file-metric="modified" title={t('ui.workingDirectoryFileStatusBar.lastModificationOnDisk')}>
          {t('ui.workingDirectoryFileStatusBar.modifiedAt', { date: formatDate(modifiedAt, locale) })}
        </span>
      )}
    </div>
  );
};

export const textEncodingLabel = (encoding: TextFileEncodingDto): string => ENCODING_LABELS[encoding];
