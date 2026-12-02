import type { CatalogTranslateFn } from '@/i18n';
import type { Dispatch, SetStateAction } from 'react';
import type { ConfirmDialogState, InputDialogOption, InputDialogState } from '@/app/state/contracts';
import { gitClient } from '@/services/gitClient';
import type { WorkingDirectoryEntryDto, WorkingDirectoryMoveDto, WorkingDirectoryMutationResultDto } from '@/shared/ipc/contracts/git';
import type { ToastMessage } from '@/types/git';
import { copyTextToClipboard } from '@/utils/clipboard';
import {
  addAffixMoves,
  basename,
  changeExtensionMoves,
  commonEntryParent,
  getTopLevelEntries,
  gitignorePatterns,
  hasNestedSelection,
  isEntryName,
  isSameOrDescendantPath,
  normalizeNameMoves,
  parentPath,
  removeAffixMoves,
  selectedPathText,
  sortByFileTypeMoves,
} from './workingDirectoryToolTransforms';

type RunMutation = (action: () => Promise<WorkingDirectoryMutationResultDto>, removedDirectories?: string[], invalidatedEntries?: string[]) => Promise<boolean>;

type Params = {
  t: CatalogTranslateFn;
  repoPath: string;
  setConfirmDialog: Dispatch<SetStateAction<ConfirmDialogState | null>>;
  setInputDialog: Dispatch<SetStateAction<InputDialogState | null>>;
  setToast: (message: ToastMessage | null) => void;
  runMutation: RunMutation;
  loadDirectory: (parentPath?: string, options?: { silent?: boolean }) => Promise<WorkingDirectoryEntryDto[]>;
};

const hasPathSeparator = (value: string) => /[\\/]/.test(value);
const boolValue = (value: string | undefined) => value === 'true';
const joinPath = (parent: string, name: string) => (parent ? `${parent}/${name}` : name);

const validateMoves = (moves: WorkingDirectoryMoveDto[], t: CatalogTranslateFn): string | null => {
  if (moves.length === 0) return t('ui.workingDirectoryToolActions.noneOfTheSelectedNamesWouldChange');
  if (moves.some((move) => !isEntryName(basename(move.targetPath)))) return t('ui.workingDirectoryToolActions.theSettingsProduceAnInvalidFileOr');
  return null;
};

export const createWorkingDirectoryToolActions = ({ t, repoPath, setConfirmDialog, setInputDialog, setToast, runMutation, loadDirectory }: Params) => {
  const executeNameMoves = async (entries: WorkingDirectoryEntryDto[], moves: WorkingDirectoryMoveDto[], successMessage: string) => {
    const validationError = validateMoves(moves, t);
    if (validationError) {
      setToast({ msg: validationError, isError: true });
      return;
    }
    const topLevelEntries = getTopLevelEntries(entries);
    const ok = await runMutation(
      () => gitClient.applyWorkingDirectoryMoves(moves, false, repoPath),
      topLevelEntries.filter((entry) => entry.kind === 'directory').map((entry) => entry.path),
      moves.map((move) => move.sourcePath),
    );
    if (ok) setToast({ msg: successMessage, isError: false });
  };

  const moveTo = async (entries: WorkingDirectoryEntryDto[]) => {
    const selectedEntries = entries.filter((entry) => entry.path);
    if (hasNestedSelection(selectedEntries)) {
      setToast({
        msg: t('ui.workingDirectoryToolActions.theSelectionContainsAFolderAndEntries'),
        isError: true,
      });
      return;
    }
    const topLevelEntries = selectedEntries;
    const result = await gitClient.listWorkingDirectoryFolders(repoPath);
    if (!result.success) {
      setToast({ msg: result.error || t('ui.workingDirectoryToolActions.couldNotLoadDestinationFolders'), isError: true });
      return;
    }
    const selectedFolders = topLevelEntries.filter((entry) => entry.kind === 'directory');
    const folderOptions = (folderPaths: string[]): InputDialogOption[] =>
      folderPaths
        .filter((folderPath) => selectedFolders.every((entry) => !isSameOrDescendantPath(folderPath, entry.path)))
        .map((folderPath) => ({
          value: folderPath,
          label: folderPath ? basename(folderPath) : t('ui.workingDirectoryToolActions.repositoryRoot'),
          ...(topLevelEntries.some((entry) => parentPath(entry.path) !== folderPath) ? {} : { disabled: true }),
        }));
    const initialOptions = folderOptions(['', ...result.data]);
    const defaultDestination = initialOptions.find((option) => !option.disabled);
    if (!defaultDestination) {
      setToast({ msg: t('ui.workingDirectoryToolActions.noValidDestinationFolderIsAvailable'), isError: true });
      return;
    }
    setInputDialog({
      title: t('ui.workingDirectoryToolActions.moveToFolder'),
      message: t('ui.workingDirectoryToolActions.moveEntries', { count: topLevelEntries.length }),
      fields: [
        {
          id: 'destination',
          label: t('ui.workingDirectoryToolActions.destinationFolder'),
          type: 'folder-tree',
          defaultValue: defaultDestination.value,
          options: initialOptions,
          loadChildren: async (parentPath) => {
            const childResult = await gitClient.listWorkingDirectoryFolders(repoPath, parentPath);
            if (!childResult.success) throw new Error(childResult.error || t('ui.workingDirectoryToolActions.couldNotLoadDestinationFolders'));
            return folderOptions(childResult.data);
          },
        },
      ],
      contextItems: [{ label: t('ui.workingDirectoryToolActions.selectedEntries'), value: String(topLevelEntries.length) }],
      irreversible: false,
      consequences: t('ui.workingDirectoryToolActions.existingFilesAndFoldersWillNotBe'),
      confirmLabel: t('ui.workingDirectoryToolActions.moveSelected'),
      onSubmit: async (values) => {
        const destination = values.destination || '';
        const moves = topLevelEntries
          .map((entry) => ({ sourcePath: entry.path, targetPath: joinPath(destination, basename(entry.path)) }))
          .filter((move) => move.sourcePath !== move.targetPath);
        if (moves.length === 0) {
          setToast({ msg: t('ui.workingDirectoryToolActions.theSelectedEntriesAreAlreadyInThis'), isError: true });
          return;
        }
        const ok = await runMutation(
          () => gitClient.applyWorkingDirectoryMoves(moves, false, repoPath),
          topLevelEntries.filter((entry) => entry.kind === 'directory').map((entry) => entry.path),
          moves.map((move) => move.sourcePath),
        );
        if (ok)
          setToast({
            msg: t('ui.workingDirectoryToolActions.entriesMoved', { count: moves.length }),
            isError: false,
          });
      },
    });
  };

  const addAffixes = (entries: WorkingDirectoryEntryDto[]) =>
    setInputDialog({
      title: t('ui.workingDirectoryToolActions.addPrefixSuffix'),
      message: t('ui.workingDirectoryToolActions.changeAffix', { count: getTopLevelEntries(entries).length }),
      fields: [
        {
          id: 'prefix',
          label: t('ui.workingDirectoryToolActions.prefix'),
          placeholder: t('ui.workingDirectoryToolActions.forExampleArchive'),
          helperText: t('ui.workingDirectoryToolActions.optionalPathSeparatorsAreNotAllowed'),
          validate: (value, values) => {
            if (hasPathSeparator(value)) return t('ui.workingDirectoryToolActions.aPrefixCannotContainAPathSeparator');
            if (!value.trim() && !(values.suffix || '').trim()) return t('ui.workingDirectoryToolActions.enterAPrefixOrASuffix');
            return null;
          },
        },
        {
          id: 'suffix',
          label: t('ui.workingDirectoryToolActions.suffix'),
          placeholder: t('ui.workingDirectoryToolActions.forExampleOld'),
          helperText: t('ui.workingDirectoryToolActions.optionalForFilesItIsPlacedBefore'),
          validate: (value, values) => {
            if (hasPathSeparator(value)) return t('ui.workingDirectoryToolActions.aSuffixCannotContainAPathSeparator');
            if (!value.trim() && !(values.prefix || '').trim()) return t('ui.workingDirectoryToolActions.enterAPrefixOrASuffix');
            return null;
          },
        },
      ],
      contextItems: [{ label: t('ui.workingDirectoryToolActions.selectedEntries'), value: String(getTopLevelEntries(entries).length) }],
      irreversible: false,
      consequences: t('ui.workingDirectoryToolActions.existingFilesAndFoldersWillNotBeOverwritten'),
      confirmLabel: t('ui.workingDirectoryToolActions.renameSelected'),
      onSubmit: async (values) => {
        const prefix = values.prefix || '';
        const suffix = values.suffix || '';
        if (!prefix.trim() && !suffix.trim()) {
          setToast({ msg: t('ui.workingDirectoryToolActions.enterAPrefixOrASuffix'), isError: true });
          return;
        }
        await executeNameMoves(entries, addAffixMoves(entries, prefix, suffix), t('ui.workingDirectoryToolActions.selectedEntriesRenamed'));
      },
    });

  const removeAffixes = (entries: WorkingDirectoryEntryDto[]) =>
    setInputDialog({
      title: t('ui.workingDirectoryToolActions.removePrefixSuffix'),
      message: t('ui.workingDirectoryToolActions.removeMatchingTextFromTheBeginningAnd'),
      fields: [
        {
          id: 'prefix',
          label: t('ui.workingDirectoryToolActions.prefixToRemove'),
          placeholder: t('ui.workingDirectoryToolActions.forExampleArchive'),
          validate: (value, values) => {
            if (hasPathSeparator(value)) return t('ui.workingDirectoryToolActions.aPrefixCannotContainAPathSeparator');
            if (!value && !values.suffix) return t('ui.workingDirectoryToolActions.enterAPrefixOrASuffix');
            return null;
          },
        },
        {
          id: 'suffix',
          label: t('ui.workingDirectoryToolActions.suffixToRemove'),
          placeholder: t('ui.workingDirectoryToolActions.forExampleOld'),
          helperText: t('ui.workingDirectoryToolActions.forFilesThisIsRemovedBeforeThe'),
          validate: (value, values) => {
            if (hasPathSeparator(value)) return t('ui.workingDirectoryToolActions.aSuffixCannotContainAPathSeparator');
            if (!value && !values.prefix) return t('ui.workingDirectoryToolActions.enterAPrefixOrASuffix');
            return null;
          },
        },
      ],
      contextItems: [{ label: t('ui.workingDirectoryToolActions.selectedEntries'), value: String(getTopLevelEntries(entries).length) }],
      irreversible: false,
      consequences: t('ui.workingDirectoryToolActions.namesWithoutTheSpecifiedPrefixOrSuffix'),
      confirmLabel: t('ui.workingDirectoryToolActions.removeAndRename'),
      onSubmit: async (values) => {
        await executeNameMoves(
          entries,
          removeAffixMoves(entries, values.prefix || '', values.suffix || ''),
          t('ui.workingDirectoryToolActions.matchingPrefixesAndSuffixesRemoved'),
        );
      },
    });

  const changeExtension = (entries: WorkingDirectoryEntryDto[]) =>
    setInputDialog({
      title: t('ui.workingDirectoryToolActions.changeFileExtension'),
      message: t('ui.workingDirectoryToolActions.changeFileExtensionDescription', { count: entries.length }),
      fields: [
        {
          id: 'extension',
          label: t('ui.workingDirectoryToolActions.newExtension'),
          placeholder: t('ui.workingDirectoryToolActions.jpg'),
          helperText: t('ui.workingDirectoryToolActions.enterTheExtensionWithOrWithoutA'),
          required: true,
          validate: (value) => (/^\.?[^.\\/]+$/.test(value.trim()) ? null : t('ui.workingDirectoryToolActions.enterOneValidExtensionForExampleJpg')),
        },
      ],
      contextItems: [{ label: t('ui.workingDirectoryToolActions.selectedFiles'), value: String(entries.length) }],
      irreversible: false,
      consequences: t('ui.workingDirectoryToolActions.existingFilesWillNotBeOverwritten'),
      confirmLabel: t('ui.workingDirectoryToolActions.changeExtension'),
      onSubmit: async (values) => {
        const extension = (values.extension || '').trim();
        await executeNameMoves(entries, changeExtensionMoves(entries, extension), t('ui.workingDirectoryToolActions.fileExtensionsChanged'));
      },
    });

  const normalizeNames = (entries: WorkingDirectoryEntryDto[]) =>
    setInputDialog({
      title: t('ui.workingDirectoryToolActions.normalizeNames'),
      message: t('ui.workingDirectoryToolActions.normalizeEntriesDescription', { count: getTopLevelEntries(entries).length }),
      fields: [
        {
          id: 'lowercase',
          label: t('ui.workingDirectoryToolActions.convertToLowercase'),
          type: 'checkbox',
          defaultValue: 'true',
          validate: (_value, values) =>
            boolValue(values.lowercase) || boolValue(values.hyphens) || boolValue(values.umlauts)
              ? null
              : t('ui.workingDirectoryToolActions.selectAtLeastOneNormalization'),
        },
        {
          id: 'hyphens',
          label: t('ui.workingDirectoryToolActions.replaceSpacesWithHyphens'),
          type: 'checkbox',
          defaultValue: 'true',
        },
        {
          id: 'umlauts',
          label: t('ui.workingDirectoryToolActions.replaceGermanUmlauts'),
          helperText: t('ui.workingDirectoryToolActions.aeOeUeSs'),
          type: 'checkbox',
          defaultValue: 'true',
        },
      ],
      contextItems: [{ label: t('ui.workingDirectoryToolActions.selectedEntries'), value: String(getTopLevelEntries(entries).length) }],
      irreversible: false,
      consequences: t('ui.workingDirectoryToolActions.existingFilesAndFoldersWillNotBeOverwritten'),
      confirmLabel: t('ui.workingDirectoryToolActions.normalizeNames'),
      onSubmit: async (values) => {
        const moves = normalizeNameMoves(entries, {
          lowercase: boolValue(values.lowercase),
          hyphenateSpaces: boolValue(values.hyphens),
          replaceUmlauts: boolValue(values.umlauts),
        });
        await executeNameMoves(entries, moves, t('ui.workingDirectoryToolActions.selectedNamesNormalized'));
      },
    });

  const sortFilesByType = async (entries: WorkingDirectoryEntryDto[]) => {
    const directoryEntries = entries.filter((entry) => entry.kind === 'directory');
    const directoryFiles = (await Promise.all(directoryEntries.map((entry) => loadDirectory(entry.path)))).flatMap((children) =>
      children.filter((entry) => entry.kind === 'file'),
    );
    const sourceEntries = [...new Map([...entries.filter((entry) => entry.kind === 'file'), ...directoryFiles].map((entry) => [entry.path, entry])).values()];
    const moves = sortByFileTypeMoves(sourceEntries);
    if (moves.length === 0) {
      setToast({ msg: t('ui.workingDirectoryToolActions.noSelectedFilesNeedToBeSorted'), isError: true });
      return;
    }
    const destinationFolders = [...new Set(moves.map((move) => parentPath(move.targetPath)))];
    setConfirmDialog({
      variant: 'confirm',
      title: t('ui.workingDirectoryToolActions.sortFilesByType'),
      message: t('ui.workingDirectoryToolActions.sortFilesDescription', { count: moves.length }),
      contextItems: [
        { label: t('ui.workingDirectoryToolActions.files'), value: String(moves.length) },
        { label: t('ui.workingDirectoryToolActions.targetFolders'), value: destinationFolders.join(', ') },
      ],
      irreversible: false,
      consequences: t('ui.workingDirectoryToolActions.missingImagesDocumentsAudioVideoArchivesOr'),
      confirmLabel: t('ui.workingDirectoryToolActions.sortFiles'),
      onConfirm: async () => {
        const ok = await runMutation(
          () => gitClient.applyWorkingDirectoryMoves(moves, true, repoPath),
          [],
          moves.map((move) => move.sourcePath),
        );
        if (ok)
          setToast({
            msg: t('ui.workingDirectoryToolActions.filesSorted', { count: moves.length }),
            isError: false,
          });
      },
    });
  };

  const cleanEmptyFolders = async (entries: WorkingDirectoryEntryDto[]) => {
    const selectedFolders = entries.filter((entry) => entry.kind === 'directory').map((entry) => entry.path);
    const folderPaths = selectedFolders.includes('') ? [] : selectedFolders;
    const result = await gitClient.findEmptyWorkingDirectoryFolders(folderPaths, repoPath);
    if (!result.success) {
      setToast({ msg: result.error || t('ui.workingDirectoryToolActions.couldNotScanForEmptyFolders'), isError: true });
      return;
    }
    const emptyFolders = result.data || [];
    if (emptyFolders.length === 0) {
      setToast({ msg: t('ui.workingDirectoryToolActions.noEmptyFoldersWereFound'), isError: false });
      return;
    }
    const contextItems = emptyFolders.slice(0, 10).map((folderPath) => ({ label: t('ui.workingDirectoryToolActions.emptyFolder'), value: folderPath }));
    if (emptyFolders.length > contextItems.length)
      contextItems.push({
        label: t('ui.workingDirectoryToolActions.more'),
        value: t('ui.workingDirectoryToolActions.additionalFolderCount', { count: emptyFolders.length - contextItems.length }),
      });
    setConfirmDialog({
      variant: 'danger',
      title: t('ui.workingDirectoryToolActions.deleteEmptyFoldersDescription', { count: emptyFolders.length }),
      message: t('ui.workingDirectoryToolActions.onlyFoldersThatAreStillEmptyWhen'),
      contextItems,
      irreversible: true,
      consequences: t('ui.workingDirectoryToolActions.theBackendRechecksEveryFolderAndNever'),
      confirmLabel: t('ui.workingDirectoryToolActions.deleteEmptyFolders'),
      onConfirm: async () => {
        const ok = await runMutation(() => gitClient.deleteEmptyWorkingDirectoryFolders(emptyFolders, repoPath), emptyFolders, emptyFolders);
        if (ok)
          setToast({
            msg: t('ui.workingDirectoryToolActions.emptyFoldersDeleted', { count: emptyFolders.length }),
            isError: false,
          });
      },
    });
  };

  const addToGitignore = (entries: WorkingDirectoryEntryDto[]) =>
    setInputDialog({
      title: t('ui.workingDirectoryToolActions.addToGitignore'),
      message: t('ui.workingDirectoryToolActions.createIgnoreRules', { count: entries.length }),
      fields: [
        {
          id: 'mode',
          label: t('ui.workingDirectoryToolActions.ruleType'),
          type: 'select',
          defaultValue: 'exact',
          options: [
            { value: 'exact', label: t('ui.workingDirectoryToolActions.exactSelectedPaths') },
            { value: 'extensions', label: t('ui.workingDirectoryToolActions.selectedFileExtensionsLog') },
          ],
        },
      ],
      contextItems: [{ label: t('ui.workingDirectoryToolActions.selectedEntries'), value: String(entries.length) }],
      irreversible: false,
      consequences: t('ui.workingDirectoryToolActions.newRulesAreAppendedToGitignoreWithout'),
      confirmLabel: t('ui.workingDirectoryToolActions.addIgnoreRules'),
      onSubmit: async (values) => {
        const patterns = gitignorePatterns(entries, values.mode === 'extensions' ? 'extensions' : 'exact');
        if (patterns.length === 0) {
          setToast({ msg: t('ui.workingDirectoryToolActions.theSelectionHasNoFileExtensionsTo'), isError: true });
          return;
        }
        const ok = await runMutation(async () => {
          for (const pattern of patterns) {
            const result = await gitClient.addIgnoreRule(pattern, repoPath);
            if (!result.success) return result;
          }
          return { success: true };
        });
        if (ok)
          setToast({
            msg: t('ui.workingDirectoryToolActions.ignoreRulesAdded', { count: patterns.length }),
            isError: false,
          });
      },
    });

  const copyPaths = async (entries: WorkingDirectoryEntryDto[], absolute: boolean) => {
    const copied = await copyTextToClipboard(selectedPathText(entries, repoPath, absolute));
    setToast({
      msg: copied
        ? absolute
          ? t('ui.workingDirectoryToolActions.absolutePathCopiedCount', { count: entries.length })
          : t('ui.workingDirectoryToolActions.relativePathCopiedCount', { count: entries.length })
        : t('ui.workingDirectoryToolActions.couldNotCopyTheSelectedPaths'),
      isError: !copied,
    });
  };

  const createArchive = (entries: WorkingDirectoryEntryDto[]) => {
    const topLevelEntries = getTopLevelEntries(entries).filter((entry) => entry.path);
    const destinationFolder = commonEntryParent(topLevelEntries);
    const defaultBaseName = topLevelEntries.length === 1 ? basename(topLevelEntries[0].path).replace(/\.[^.]+$/, '') || 'archive' : 'selection';
    setInputDialog({
      title: t('ui.workingDirectoryToolActions.createZipArchive'),
      message: t('ui.workingDirectoryToolActions.createAnArchiveContaining1SelectedEntryCount', { count: topLevelEntries.length }),
      fields: [
        {
          id: 'name',
          label: t('ui.workingDirectoryToolActions.archiveName'),
          defaultValue: `${defaultBaseName}.zip`,
          required: true,
          validate: (value) => {
            const name = value.trim();
            if (!isEntryName(name)) return t('ui.workingDirectoryToolActions.enterAZipFilenameNotAPath');
            return name.toLowerCase().endsWith('.zip') ? null : t('ui.workingDirectoryToolActions.theArchiveNameMustEndWithZip');
          },
        },
      ],
      contextItems: [
        { label: t('ui.workingDirectoryToolActions.destination'), value: destinationFolder || t('ui.workingDirectoryToolActions.repositoryRoot') },
      ],
      irreversible: false,
      consequences: t('ui.workingDirectoryToolActions.theArchiveIsCreatedWithoutExternalTools'),
      confirmLabel: t('ui.workingDirectoryToolActions.createArchive'),
      onSubmit: async (values) => {
        const targetPath = joinPath(destinationFolder, values.name.trim());
        const ok = await runMutation(() =>
          gitClient.createWorkingDirectoryArchive(
            topLevelEntries.map((entry) => entry.path),
            targetPath,
            repoPath,
          ),
        );
        if (ok) setToast({ msg: t('ui.workingDirectoryToolActions.archiveCreatedTargetPath', { targetPath }), isError: false });
      },
    });
  };

  return {
    moveTo,
    addAffixes,
    removeAffixes,
    changeExtension,
    normalizeNames,
    sortFilesByType,
    cleanEmptyFolders,
    addToGitignore,
    copyPaths,
    createArchive,
  };
};

export type WorkingDirectoryToolActions = ReturnType<typeof createWorkingDirectoryToolActions>;
