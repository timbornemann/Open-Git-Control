import type { CatalogTranslateFn } from '@/i18n';
import { Binary, Braces, Code2, FileCode2, Fingerprint, ListFilter } from 'lucide-react';
import type { TextFileEncodingDto } from '@/shared/ipc/contracts/git';
import type { LineEnding } from '@/utils/lineEndings';
import { formatJsonText, isHtmlFilePathForTools, isJsonFilePath, isXmlFilePath, isYamlFilePath, minifyJsonText, sortJsonKeys } from './fileContentTransforms';
import { formatHtmlText, formatXmlText, formatYamlText, jsonToYaml, minifyHtmlText, minifyXmlText, yamlToJson } from './structuredContentTransforms';
import {
  changeTextCase,
  decodeBase64,
  decodeUrlComponent,
  encodeBase64,
  encodeUrlComponent,
  removeDuplicateLines,
  removeEmptyLines,
  sortLines,
  trimLines,
  type TextSelection,
} from './textContentTransforms';
import { textEncodingLabel } from './WorkingDirectoryFileStatusBar';
import type { WorkingDirectoryToolGroup, WorkingDirectoryToolItem } from './WorkingDirectoryFileToolsMenu';

type ApplyTransform = (transform: (source: string) => string | Promise<string>, successMessage: string) => void;
type ApplySelectionTransform = (transform: (source: string) => string, successMessage: string) => void;
type HashAlgorithm = 'sha256' | 'sha1' | 'md5';

type Params = {
  path: string;
  selection: TextSelection;
  encoding: TextFileEncodingDto;
  lineEnding: LineEnding;
  showWhitespace: boolean;
  t: CatalogTranslateFn;
  applyTransform: ApplyTransform;
  applySelectionTransform: ApplySelectionTransform;
  requestLineAffixes: () => void;
  requestTextCompaction: () => void;
  copyJsonPath: () => void;
  requestSchemaValidation: () => void;
  validateYaml: () => void | Promise<void>;
  setTargetEncoding: (encoding: TextFileEncodingDto) => void;
  setTargetLineEnding: (lineEnding: LineEnding) => void;
  toggleWhitespace: () => void;
  showHashes: () => void;
  copyHash: (algorithm: HashAlgorithm) => void;
  copyAllHashes: () => void;
};

const buildLineItems = (params: Params): WorkingDirectoryToolItem[] => {
  const { t, applyTransform } = params;
  return [
    {
      id: 'sort-lines',
      label: t('ui.workingDirectoryFileToolGroups.sortLines'),
      action: () => applyTransform(sortLines, t('ui.workingDirectoryFileToolGroups.linesSorted')),
    },
    {
      id: 'dedupe-lines',
      label: t('ui.workingDirectoryFileToolGroups.removeDuplicateLines'),
      action: () => applyTransform(removeDuplicateLines, t('ui.workingDirectoryFileToolGroups.duplicateLinesRemoved')),
    },
    {
      id: 'empty-lines',
      label: t('ui.workingDirectoryFileToolGroups.removeEmptyLines'),
      action: () => applyTransform(removeEmptyLines, t('ui.workingDirectoryFileToolGroups.emptyLinesRemoved')),
    },
    {
      id: 'trim-lines',
      label: t('ui.workingDirectoryFileToolGroups.trimLines'),
      action: () => applyTransform(trimLines, t('ui.workingDirectoryFileToolGroups.linesTrimmed')),
    },
    { id: 'affixes', label: t('ui.workingDirectoryFileToolGroups.addPrefixSuffix'), action: params.requestLineAffixes },
    {
      id: 'uppercase',
      label: t('ui.workingDirectoryFileToolGroups.convertToUppercase'),
      action: () => applyTransform((source) => changeTextCase(source, 'upper'), t('ui.workingDirectoryFileToolGroups.convertedTextToUppercase')),
    },
    {
      id: 'lowercase',
      label: t('ui.workingDirectoryFileToolGroups.convertToLowercase'),
      action: () => applyTransform((source) => changeTextCase(source, 'lower'), t('ui.workingDirectoryFileToolGroups.convertedTextToLowercase')),
    },
    { id: 'compact', label: t('ui.workingDirectoryFileToolGroups.compactToOneLine'), action: params.requestTextCompaction },
  ];
};

const buildStructuredGroups = (params: Params): WorkingDirectoryToolGroup[] => {
  const { path, t, applyTransform } = params;
  const groups: WorkingDirectoryToolGroup[] = [];
  if (isJsonFilePath(path)) {
    groups.push({
      id: 'json',
      label: 'JSON',
      description: t('ui.workingDirectoryFileToolGroups.formatValidateAndConvert'),
      icon: Braces,
      items: [
        {
          id: 'json-format',
          label: t('ui.workingDirectoryFileToolGroups.format'),
          action: () => applyTransform(formatJsonText, t('ui.workingDirectoryFileToolGroups.jsonFormatted')),
        },
        {
          id: 'json-minify',
          label: t('ui.workingDirectoryFileToolGroups.minify'),
          action: () => applyTransform(minifyJsonText, t('ui.workingDirectoryFileToolGroups.jsonMinified')),
        },
        {
          id: 'json-sort',
          label: t('ui.workingDirectoryFileToolGroups.sortKeys'),
          action: () => applyTransform(sortJsonKeys, t('ui.workingDirectoryFileToolGroups.jsonKeysSorted')),
        },
        { id: 'json-path', label: t('ui.workingDirectoryFileToolGroups.copyPathAtSelection'), action: params.copyJsonPath },
        { id: 'json-schema', label: t('ui.workingDirectoryFileToolGroups.validateWithSchema'), action: params.requestSchemaValidation },
        {
          id: 'json-yaml',
          label: t('ui.workingDirectoryFileToolGroups.jsonYaml'),
          action: () => applyTransform(jsonToYaml, t('ui.workingDirectoryFileToolGroups.convertedToYamlTheExtensionIsUnchanged')),
        },
      ],
    });
  }
  if (isYamlFilePath(path)) {
    groups.push({
      id: 'yaml',
      label: 'YAML',
      description: t('ui.workingDirectoryFileToolGroups.formatValidateAndConvert2'),
      icon: FileCode2,
      items: [
        {
          id: 'yaml-format',
          label: t('ui.workingDirectoryFileToolGroups.format'),
          action: () => applyTransform((source) => formatYamlText(source, t), t('ui.workingDirectoryFileToolGroups.yamlFormatted')),
        },
        { id: 'yaml-validate', label: t('ui.workingDirectoryFileToolGroups.validate'), action: params.validateYaml },
        {
          id: 'yaml-json',
          label: t('ui.workingDirectoryFileToolGroups.yamlJson'),
          action: () => applyTransform((source) => yamlToJson(source, t), t('ui.workingDirectoryFileToolGroups.convertedToJsonTheExtensionIsUnchanged')),
        },
      ],
    });
  }
  if (isXmlFilePath(path) || isHtmlFilePathForTools(path)) {
    const isHtml = isHtmlFilePathForTools(path);
    groups.push({
      id: 'markup',
      label: isHtml ? 'HTML' : 'XML',
      description: t('ui.workingDirectoryFileToolGroups.formatOrMinifyMarkup'),
      icon: Code2,
      items: [
        {
          id: 'markup-format',
          label: t('ui.workingDirectoryFileToolGroups.format'),
          action: () => applyTransform(isHtml ? formatHtmlText : formatXmlText, t('ui.workingDirectoryFileToolGroups.markupFormatted')),
        },
        {
          id: 'markup-minify',
          label: t('ui.workingDirectoryFileToolGroups.minify'),
          action: () => applyTransform(isHtml ? minifyHtmlText : minifyXmlText, t('ui.workingDirectoryFileToolGroups.markupMinified')),
        },
      ],
    });
  }
  return groups;
};

export const buildWorkingDirectoryFileToolGroups = (params: Params): WorkingDirectoryToolGroup[] => {
  const { t, encoding, lineEnding, selection, applySelectionTransform } = params;
  return [
    ...buildStructuredGroups(params),
    {
      id: 'lines',
      label: t('ui.workingDirectoryFileToolGroups.editLines'),
      description: t('ui.workingDirectoryFileToolGroups.sortCleanAndChangeCasing'),
      icon: ListFilter,
      items: buildLineItems(params),
    },
    {
      id: 'encoding',
      label: t('ui.workingDirectoryFileToolGroups.encodingAndLineEndings'),
      description: `${textEncodingLabel(encoding)} · ${lineEnding === '\r\n' ? 'CRLF' : 'LF'}`,
      icon: Binary,
      items: [
        { id: 'utf8', label: 'UTF-8', active: encoding === 'utf8', action: () => params.setTargetEncoding('utf8') },
        { id: 'utf8-bom', label: 'UTF-8 BOM', active: encoding === 'utf8-bom', action: () => params.setTargetEncoding('utf8-bom') },
        { id: 'latin1', label: 'Latin-1', active: encoding === 'latin1', action: () => params.setTargetEncoding('latin1') },
        { id: 'lf', label: t('ui.workingDirectoryFileToolGroups.lineEndingsLf'), active: lineEnding === '\n', action: () => params.setTargetLineEnding('\n') },
        {
          id: 'crlf',
          label: t('ui.workingDirectoryFileToolGroups.lineEndingsCrlf'),
          active: lineEnding === '\r\n',
          action: () => params.setTargetLineEnding('\r\n'),
        },
        {
          id: 'whitespace',
          label: t('ui.workingDirectoryFileToolGroups.showInvisibleCharacters'),
          active: params.showWhitespace,
          action: params.toggleWhitespace,
        },
      ],
    },
    {
      id: 'codecs',
      label: t('ui.workingDirectoryFileToolGroups.base64AndUrlEncoding'),
      description:
        selection.from === selection.to
          ? t('ui.workingDirectoryFileToolGroups.processEntireFile')
          : t('ui.workingDirectoryFileToolGroups.processCurrentSelection'),
      icon: Fingerprint,
      items: [
        {
          id: 'base64-encode',
          label: t('ui.workingDirectoryFileToolGroups.encodeBase64'),
          action: () => applySelectionTransform(encodeBase64, t('ui.workingDirectoryFileToolGroups.base64Encoded')),
        },
        {
          id: 'base64-decode',
          label: t('ui.workingDirectoryFileToolGroups.decodeBase64'),
          action: () => applySelectionTransform(decodeBase64, t('ui.workingDirectoryFileToolGroups.base64Decoded')),
        },
        {
          id: 'url-encode',
          label: t('ui.workingDirectoryFileToolGroups.urlEncode'),
          action: () => applySelectionTransform(encodeUrlComponent, t('ui.workingDirectoryFileToolGroups.urlEncoded')),
        },
        {
          id: 'url-decode',
          label: t('ui.workingDirectoryFileToolGroups.urlDecode'),
          action: () => applySelectionTransform(decodeUrlComponent, t('ui.workingDirectoryFileToolGroups.urlDecoded')),
        },
      ],
    },
    {
      id: 'hashes',
      label: t('ui.workingDirectoryFileToolGroups.hashes'),
      description: t('ui.workingDirectoryFileToolGroups.sha256Sha1AndMd5Of'),
      icon: Fingerprint,
      items: [
        { id: 'show-hashes', label: t('ui.workingDirectoryFileToolGroups.showHashes'), action: params.showHashes },
        { id: 'copy-sha256', label: t('ui.workingDirectoryFileToolGroups.copySha256'), action: () => params.copyHash('sha256') },
        { id: 'copy-sha1', label: t('ui.workingDirectoryFileToolGroups.copySha1'), action: () => params.copyHash('sha1') },
        { id: 'copy-md5', label: t('ui.workingDirectoryFileToolGroups.copyMd5'), action: () => params.copyHash('md5') },
        { id: 'copy-all-hashes', label: t('ui.workingDirectoryFileToolGroups.copyAllHashes'), action: params.copyAllHashes },
      ],
    },
  ];
};
