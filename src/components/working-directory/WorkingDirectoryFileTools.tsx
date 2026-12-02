import { localizeError } from '@/shared/utilityMessages';
import { nativeText } from '@/shared/nativeTranslation';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Sparkles } from 'lucide-react';
import { useUIContext } from '@/contexts/AppStateContext';
import { useAppToast } from '@/hooks/useAppToast';
import { useI18n } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import type { TextFileEncodingDto, WorkingDirectoryFileInfoDto } from '@/shared/ipc/contracts/git';
import type { RepositoryFileContextDto } from '@/shared/ipc/repositoryFiles';
import { copyTextToClipboard } from '@/utils/clipboard';
import type { LineEnding } from '@/utils/lineEndings';
import { compactTextToSingleLine, getJsonPathAtOffset } from './fileContentTransforms';
import { validateJsonWithSchema, validateYamlText } from './structuredContentTransforms';
import { addToLines, replaceTextSelection, selectedTextOrDocument, type TextSelection } from './textContentTransforms';
import { textEncodingLabel } from './WorkingDirectoryFileStatusBar';
import { BASE64_DECODE_ERROR, URL_DECODE_ERROR } from '@/shared/fileCodecMessages';
import { WorkingDirectoryFileToolsMenu } from './WorkingDirectoryFileToolsMenu';
import { buildWorkingDirectoryFileToolGroups } from './workingDirectoryFileToolGroups';
import '@/styles/working-directory-file-tools.css';

type Props = {
  repoPath?: string;
  path: string;
  text: string;
  selection?: TextSelection;
  encoding?: TextFileEncodingDto;
  lineEnding?: LineEnding;
  showWhitespace?: boolean;
  onChange: (text: string) => void;
  onEncodingChange?: (encoding: TextFileEncodingDto) => void;
  onLineEndingChange?: (lineEnding: LineEnding) => void;
  onShowWhitespaceChange?: (show: boolean) => void;
  context?: RepositoryFileContextDto;
  readOnly?: boolean;
};

type FileHashes = NonNullable<WorkingDirectoryFileInfoDto['hashes']>;
type HashAlgorithm = keyof FileHashes;

export const WorkingDirectoryFileTools: React.FC<Props> = ({
  repoPath = '',
  path,
  text,
  selection = { from: 0, to: 0 },
  encoding = 'utf8',
  lineEnding = '\n',
  showWhitespace = false,
  onChange,
  onEncodingChange = () => undefined,
  onLineEndingChange = () => undefined,
  onShowWhitespaceChange = () => undefined,
  context,
  readOnly = false,
}) => {
  const { t } = useI18n();
  const { setConfirmDialog, setInputDialog } = useUIContext();
  const showToast = useAppToast();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const scope = JSON.stringify([repoPath, path, context?.source, context?.commitHash, text, encoding, lineEnding, readOnly]);
  const currentScope = useMemo(() => ({ scope }), [scope]);
  const scopeRef = useRef<typeof currentScope | null>(currentScope);
  scopeRef.current = currentScope;
  const isCurrent = () => scopeRef.current === currentScope;
  useLayoutEffect(() => {
    scopeRef.current = currentScope;
    return () => {
      if (scopeRef.current === currentScope) scopeRef.current = null;
    };
  }, [currentScope]);

  useEffect(() => {
    setOpen(false);
    setActiveGroup(null);
  }, [path, repoPath, context?.source, context?.commitHash]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!hostRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setActiveGroup(null);
      }
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  const closeMenu = () => {
    setOpen(false);
    setActiveGroup(null);
  };

  const applyTransform = (transform: (source: string) => string | Promise<string>, successMessage: string) => {
    if (readOnly || !isCurrent()) return;
    closeMenu();
    const commit = (transformed: string) => {
      if (!isCurrent()) return;
      if (transformed === text) {
        showToast(t('ui.workingDirectoryFileTools.noChangeWasNeeded'), false);
        return;
      }
      onChange(transformed);
      showToast(successMessage, false);
    };
    const reportError = (error: unknown) => {
      if (!isCurrent()) return;
      showToast(error instanceof Error ? localizeError(error, t) : t('ui.workingDirectoryFileTools.couldNotProcessTheFile'), true);
    };
    try {
      const transformed = transform(text);
      if (typeof transformed === 'string') commit(transformed);
      else void transformed.then(commit).catch(reportError);
    } catch (error: unknown) {
      reportError(error);
    }
  };

  const applySelectionTransform = (transform: (source: string) => string, successMessage: string) => {
    if (readOnly || !isCurrent()) return;
    const target = selectedTextOrDocument(text, selection);
    closeMenu();
    try {
      onChange(replaceTextSelection(text, target.selection, transform(target.value)));
      showToast(successMessage, false);
    } catch (error: unknown) {
      const message = error instanceof Error ? localizeError(error, t) : t('ui.workingDirectoryFileTools.couldNotProcessTheText');
      const known = [BASE64_DECODE_ERROR, URL_DECODE_ERROR].find((entry) => nativeText('en', entry) === message);
      showToast(known ? t('native.' + known) : message, true);
    }
  };

  const requestLineAffixes = () => {
    closeMenu();
    setInputDialog({
      title: t('ui.workingDirectoryFileTools.prefixSuffixPerLine'),
      message: t('ui.workingDirectoryFileTools.theValuesAreAppliedToEveryLine'),
      fields: [
        { id: 'prefix', label: t('ui.workingDirectoryFileTools.prefix') },
        { id: 'suffix', label: t('ui.workingDirectoryFileTools.suffix') },
      ],
      contextItems: [{ label: t('ui.workingDirectoryFileTools.file'), value: path }],
      irreversible: false,
      consequences: t('ui.workingDirectoryFileTools.theChangeRemainsInTheEditorUntil'),
      confirmLabel: t('ui.workingDirectoryFileTools.apply'),
      onSubmit: (values) => {
        if (readOnly || !isCurrent()) return;
        onChange(addToLines(text, values.prefix || '', values.suffix || ''));
        showToast(t('ui.workingDirectoryFileTools.prefixSuffixAdded'), false);
      },
    });
  };

  const requestTextCompaction = () => {
    closeMenu();
    const compacted = compactTextToSingleLine(text);
    if (compacted === text) {
      showToast(t('ui.workingDirectoryFileTools.theTextIsAlreadyCompactedToOne'), false);
      return;
    }
    setConfirmDialog({
      variant: 'danger',
      title: t('ui.workingDirectoryFileTools.compactTextToOneLine'),
      message: t('ui.workingDirectoryFileTools.blankLinesAndOuterWhitespaceAreRemoved'),
      contextItems: [{ label: t('ui.workingDirectoryFileTools.file'), value: path }],
      irreversible: false,
      consequences: t('ui.workingDirectoryFileTools.thisCanChangeTheMeaningOfSource'),
      confirmLabel: t('ui.workingDirectoryFileTools.compact'),
      onConfirm: () => {
        if (readOnly || !isCurrent()) return;
        onChange(compacted);
        showToast(t('ui.workingDirectoryFileTools.textCompacted'), false);
      },
    });
  };

  const requestSchemaValidation = () => {
    closeMenu();
    setInputDialog({
      title: t('ui.workingDirectoryFileTools.validateWithJsonSchema'),
      message: t('ui.workingDirectoryFileTools.pasteTheJsonSchemaToValidateThis'),
      fields: [
        {
          id: 'schema',
          label: t('ui.workingDirectoryFileTools.jsonSchema'),
          required: true,
          multiline: true,
          rows: 12,
          defaultValue: '{\n  "type": "object"\n}',
        },
      ],
      contextItems: [{ label: t('ui.workingDirectoryFileTools.file'), value: path }],
      irreversible: false,
      consequences: t('ui.workingDirectoryFileTools.theFileIsOnlyValidatedAndIs'),
      confirmLabel: t('ui.workingDirectoryFileTools.validate'),
      onSubmit: async (values) => {
        try {
          const errors = await validateJsonWithSchema(text, values.schema || '');
          if (!isCurrent()) return;
          if (errors.length === 0) {
            showToast(t('ui.workingDirectoryFileTools.jsonMatchesTheSchema'), false);
            return;
          }
          setConfirmDialog({
            variant: 'confirm',
            title: t('ui.workingDirectoryFileTools.schemaValidationFailed'),
            message: t('ui.workingDirectoryFileTools.errorsCountIssueSFound', { errorsCount: errors.length }),
            contextItems: errors.slice(0, 12).map((error, index) => ({ label: `#${index + 1}`, value: error })),
            irreversible: false,
            consequences: errors.length > 12 ? t('ui.workingDirectoryFileTools.onlyTheFirst12IssuesAreShown') : '',
            confirmLabel: t('ui.common.close'),
            onConfirm: () => undefined,
          });
        } catch (error: unknown) {
          if (!isCurrent()) return;
          showToast(error instanceof Error ? localizeError(error, t) : t('ui.workingDirectoryFileTools.validationFailed'), true);
        }
      },
    });
  };

  const copyJsonPath = async () => {
    closeMenu();
    try {
      const jsonPath = getJsonPathAtOffset(text, selection.from);
      const copied = await copyTextToClipboard(jsonPath);
      showToast(
        copied ? t('ui.workingDirectoryFileTools.copiedJsonPathJsonPath', { jsonPath }) : t('ui.workingDirectoryFileTools.couldNotCopyTheJsonPath'),
        !copied,
      );
    } catch (error: unknown) {
      showToast(error instanceof Error ? localizeError(error, t) : t('ui.workingDirectoryFileTools.couldNotDetermineTheJsonPath'), true);
    }
  };

  const loadSavedHashes = async (): Promise<FileHashes | null> => {
    const result = context ? await gitClient.getRepositoryFileInfo(context) : await gitClient.getWorkingDirectoryFileInfo(path, repoPath);
    if (!isCurrent()) return null;
    if (!result.success || !result.data?.hashes) {
      showToast(
        ('hashError' in (result.data || {}) ? (result.data as WorkingDirectoryFileInfoDto).hashError : undefined) ||
          result.error ||
          t('ui.workingDirectoryFileTools.couldNotCalculateHashes'),
        true,
      );
      return null;
    }
    return result.data.hashes;
  };

  const copyHashes = async (hashes: FileHashes, algorithm?: HashAlgorithm): Promise<void> => {
    const labels: Record<HashAlgorithm, string> = { sha256: 'SHA-256', sha1: 'SHA-1', md5: 'MD5' };
    const value = algorithm ? hashes[algorithm] : (Object.keys(labels) as HashAlgorithm[]).map((key) => `${labels[key]}: ${hashes[key]}`).join('\n');
    const copied = await copyTextToClipboard(value);
    const targetLabel = algorithm ? labels[algorithm] : t('ui.workingDirectoryFileTools.allHashes');
    showToast(
      copied
        ? t('ui.workingDirectoryFileTools.targetLabelCopied', { targetLabel })
        : t('ui.workingDirectoryFileTools.couldNotCopyTargetLabel', { targetLabel }),
      !copied,
    );
  };

  const copySavedHashes = async (algorithm?: HashAlgorithm) => {
    closeMenu();
    const hashes = await loadSavedHashes();
    if (hashes) await copyHashes(hashes, algorithm);
  };

  const showHashes = async () => {
    closeMenu();
    const hashes = await loadSavedHashes();
    if (!hashes) return;
    setConfirmDialog({
      variant: 'confirm',
      title: t('ui.workingDirectoryFileTools.hashesOfTheSavedFile'),
      message: context
        ? t('ui.workingDirectoryFileTools.theseValuesReferToTheSelectedSaved')
        : t('ui.workingDirectoryFileTools.theseValuesReferToTheCurrentBytes'),
      contextItems: [
        { label: 'SHA-256', value: hashes.sha256 },
        { label: 'SHA-1', value: hashes.sha1 },
        { label: 'MD5', value: hashes.md5 },
      ],
      irreversible: false,
      consequences: t('ui.workingDirectoryFileTools.unsavedChangesAreNotIncluded'),
      confirmLabel: t('ui.common.close'),
      secondaryActionLabel: t('ui.workingDirectoryFileTools.copyAll'),
      secondaryActionVariant: 'default',
      onConfirm: () => undefined,
      onSecondaryAction: () => copyHashes(hashes),
    });
  };

  const setTargetEncoding = (target: TextFileEncodingDto) => {
    if (readOnly || !isCurrent()) return;
    closeMenu();
    if (target === 'latin1' && [...text].some((character) => (character.codePointAt(0) || 0) > 0xff)) {
      showToast(t('ui.workingDirectoryFileTools.theTextContainsCharactersThatLatin1'), true);
      return;
    }
    onEncodingChange(target);
    showToast(t('ui.workingDirectoryFileTools.targetEncodingTextEncodingLabelSaveToApply', { textEncodingLabel: textEncodingLabel(target) }), false);
  };

  const groups = buildWorkingDirectoryFileToolGroups({
    path,
    selection,
    encoding,
    lineEnding,
    showWhitespace,
    t,
    applyTransform,
    applySelectionTransform,
    requestLineAffixes,
    requestTextCompaction,
    copyJsonPath: () => void copyJsonPath(),
    requestSchemaValidation,
    validateYaml: async () => {
      closeMenu();
      try {
        await validateYamlText(text, t);
        if (!isCurrent()) return;
        showToast(t('ui.workingDirectoryFileTools.yamlIsValid'), false);
      } catch (error: unknown) {
        if (!isCurrent()) return;
        showToast(error instanceof Error ? localizeError(error, t) : t('ui.workingDirectoryFileTools.yamlIsInvalid'), true);
      }
    },
    setTargetEncoding,
    setTargetLineEnding: (target) => {
      if (readOnly || !isCurrent()) return;
      closeMenu();
      onLineEndingChange(target);
    },
    toggleWhitespace: () => {
      closeMenu();
      onShowWhitespaceChange(!showWhitespace);
    },
    showHashes: () => void showHashes(),
    copyHash: (algorithm) => void copySavedHashes(algorithm),
    copyAllHashes: () => void copySavedHashes(),
  }).map((group) => ({
    ...group,
    items: group.items.map((item) => ({
      ...item,
      disabled:
        readOnly &&
        !['whitespace', 'json-path', 'json-schema', 'yaml-validate', 'show-hashes', 'copy-sha256', 'copy-sha1', 'copy-md5', 'copy-all-hashes'].includes(
          item.id,
        ),
    })),
  }));

  return (
    <div className="working-file-tools" ref={hostRef}>
      <button
        type="button"
        className={`working-file-viewer__button${open ? ' is-active' : ''}`}
        data-tutorial="file-tools"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setOpen((current) => !current);
          setActiveGroup(null);
        }}
      >
        <Sparkles size={14} />
        {t('ui.workingDirectoryFileTools.tools')}
        <ChevronDown size={12} />
      </button>
      {open && (
        <WorkingDirectoryFileToolsMenu
          groups={groups}
          activeGroup={activeGroup}
          ariaLabel={t('ui.workingDirectoryFileTools.fileTools')}
          backLabel={t('ui.workingDirectoryFileTools.backToAllTools')}
          onGroupChange={setActiveGroup}
        />
      )}
    </div>
  );
};
