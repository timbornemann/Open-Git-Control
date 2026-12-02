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
  uiText: (source: string, ...values: unknown[]) => string;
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
const validateMoves = (moves: WorkingDirectoryMoveDto[]): string | null => {
  if (moves.length === 0) return 'None of the selected names would change.';
  if (moves.some((move) => !isEntryName(basename(move.targetPath)))) return 'The settings produce an invalid file or folder name.';
  return null;
};

export const createWorkingDirectoryToolActions = ({ uiText, repoPath, setConfirmDialog, setInputDialog, setToast, runMutation, loadDirectory }: Params) => {
  const formatCount = (count: number, singular: string, plural = `${singular}s`) => uiText(count === 1 ? `{0} ${singular}` : `{0} ${plural}`, count);
  const executeNameMoves = async (entries: WorkingDirectoryEntryDto[], moves: WorkingDirectoryMoveDto[], successMessage: string) => {
    const validationError = validateMoves(moves);
    if (validationError) {
      setToast({ msg: uiText(validationError), isError: true });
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
        msg: uiText('The selection contains a folder and entries inside it. Select either the folder or its contents before moving.'),
        isError: true,
      });
      return;
    }
    const topLevelEntries = selectedEntries;
    const result = await gitClient.listWorkingDirectoryFolders(repoPath);
    if (!result.success) {
      setToast({ msg: result.error || uiText('Could not load destination folders.'), isError: true });
      return;
    }
    const selectedFolders = topLevelEntries.filter((entry) => entry.kind === 'directory');
    const folderOptions = (folderPaths: string[]): InputDialogOption[] =>
      folderPaths
        .filter((folderPath) => selectedFolders.every((entry) => !isSameOrDescendantPath(folderPath, entry.path)))
        .map((folderPath) => ({
          value: folderPath,
          label: folderPath ? basename(folderPath) : uiText('Repository root'),
          ...(topLevelEntries.some((entry) => parentPath(entry.path) !== folderPath) ? {} : { disabled: true }),
        }));
    const initialOptions = folderOptions(['', ...result.data]);
    const defaultDestination = initialOptions.find((option) => !option.disabled);
    if (!defaultDestination) {
      setToast({ msg: uiText('No valid destination folder is available.'), isError: true });
      return;
    }
    setInputDialog({
      title: uiText('Move to folder'),
      message: uiText('Move {0} to another folder in this repository.', formatCount(topLevelEntries.length, 'selected entry', 'selected entries')),
      fields: [
        {
          id: 'destination',
          label: uiText('Destination folder'),
          type: 'folder-tree',
          defaultValue: defaultDestination.value,
          options: initialOptions,
          loadChildren: async (parentPath) => {
            const childResult = await gitClient.listWorkingDirectoryFolders(repoPath, parentPath);
            if (!childResult.success) throw new Error(childResult.error || uiText('Could not load destination folders.'));
            return folderOptions(childResult.data);
          },
        },
      ],
      contextItems: [{ label: uiText('Selected entries'), value: String(topLevelEntries.length) }],
      irreversible: false,
      consequences: uiText('Existing files and folders will not be overwritten. Invalid destinations inside selected folders are excluded.'),
      confirmLabel: uiText('Move selected'),
      onSubmit: async (values) => {
        const destination = values.destination || '';
        const moves = topLevelEntries
          .map((entry) => ({ sourcePath: entry.path, targetPath: joinPath(destination, basename(entry.path)) }))
          .filter((move) => move.sourcePath !== move.targetPath);
        if (moves.length === 0) {
          setToast({ msg: uiText('The selected entries are already in this folder.'), isError: true });
          return;
        }
        const ok = await runMutation(
          () => gitClient.applyWorkingDirectoryMoves(moves, false, repoPath),
          topLevelEntries.filter((entry) => entry.kind === 'directory').map((entry) => entry.path),
          moves.map((move) => move.sourcePath),
        );
        if (ok) setToast({ msg: uiText('{0} moved.', formatCount(moves.length, 'entry', 'entries')), isError: false });
      },
    });
  };

  const addAffixes = (entries: WorkingDirectoryEntryDto[]) =>
    setInputDialog({
      title: uiText('Add prefix / suffix'),
      message: uiText(
        'Add a prefix and/or suffix to {0}. For files, the suffix is inserted before the extension.',
        formatCount(getTopLevelEntries(entries).length, 'selected entry', 'selected entries'),
      ),
      fields: [
        {
          id: 'prefix',
          label: uiText('Prefix'),
          placeholder: uiText('for example, archive-'),
          helperText: uiText('Optional. Path separators are not allowed.'),
          validate: (value, values) => {
            if (hasPathSeparator(value)) return uiText('A prefix cannot contain a path separator.');
            if (!value.trim() && !(values.suffix || '').trim()) return uiText('Enter a prefix or a suffix.');
            return null;
          },
        },
        {
          id: 'suffix',
          label: uiText('Suffix'),
          placeholder: uiText('for example, -old'),
          helperText: uiText('Optional. For files, it is placed before the extension.'),
          validate: (value, values) => {
            if (hasPathSeparator(value)) return uiText('A suffix cannot contain a path separator.');
            if (!value.trim() && !(values.prefix || '').trim()) return uiText('Enter a prefix or a suffix.');
            return null;
          },
        },
      ],
      contextItems: [{ label: uiText('Selected entries'), value: String(getTopLevelEntries(entries).length) }],
      irreversible: false,
      consequences: uiText('Existing files and folders will not be overwritten.'),
      confirmLabel: uiText('Rename selected'),
      onSubmit: async (values) => {
        const prefix = values.prefix || '';
        const suffix = values.suffix || '';
        if (!prefix.trim() && !suffix.trim()) {
          setToast({ msg: uiText('Enter a prefix or a suffix.'), isError: true });
          return;
        }
        await executeNameMoves(entries, addAffixMoves(entries, prefix, suffix), uiText('Selected entries renamed.'));
      },
    });

  const removeAffixes = (entries: WorkingDirectoryEntryDto[]) =>
    setInputDialog({
      title: uiText('Remove prefix / suffix'),
      message: uiText('Remove matching text from the beginning and/or end of the selected names.'),
      fields: [
        {
          id: 'prefix',
          label: uiText('Prefix to remove'),
          placeholder: uiText('for example, archive-'),
          validate: (value, values) => {
            if (hasPathSeparator(value)) return uiText('A prefix cannot contain a path separator.');
            if (!value && !values.suffix) return uiText('Enter a prefix or a suffix.');
            return null;
          },
        },
        {
          id: 'suffix',
          label: uiText('Suffix to remove'),
          placeholder: uiText('for example, -old'),
          helperText: uiText('For files, this is removed before the extension.'),
          validate: (value, values) => {
            if (hasPathSeparator(value)) return uiText('A suffix cannot contain a path separator.');
            if (!value && !values.prefix) return uiText('Enter a prefix or a suffix.');
            return null;
          },
        },
      ],
      contextItems: [{ label: uiText('Selected entries'), value: String(getTopLevelEntries(entries).length) }],
      irreversible: false,
      consequences: uiText('Names without the specified prefix or suffix remain unchanged.'),
      confirmLabel: uiText('Remove and rename'),
      onSubmit: async (values) => {
        await executeNameMoves(entries, removeAffixMoves(entries, values.prefix || '', values.suffix || ''), uiText('Matching prefixes and suffixes removed.'));
      },
    });

  const changeExtension = (entries: WorkingDirectoryEntryDto[]) =>
    setInputDialog({
      title: uiText('Change file extension'),
      message: uiText('Change the extension of {0}.', formatCount(entries.length, 'selected file')),
      fields: [
        {
          id: 'extension',
          label: uiText('New extension'),
          placeholder: 'jpg',
          helperText: uiText('Enter the extension with or without a leading dot.'),
          required: true,
          validate: (value) => (/^\.?[^.\\/]+$/.test(value.trim()) ? null : uiText('Enter one valid extension, for example "jpg".')),
        },
      ],
      contextItems: [{ label: uiText('Selected files'), value: String(entries.length) }],
      irreversible: false,
      consequences: uiText('Existing files will not be overwritten.'),
      confirmLabel: uiText('Change extension'),
      onSubmit: async (values) => {
        const extension = (values.extension || '').trim();
        await executeNameMoves(entries, changeExtensionMoves(entries, extension), uiText('File extensions changed.'));
      },
    });

  const normalizeNames = (entries: WorkingDirectoryEntryDto[]) =>
    setInputDialog({
      title: uiText('Normalize names'),
      message: uiText('Apply consistent naming to {0}.', formatCount(getTopLevelEntries(entries).length, 'selected entry', 'selected entries')),
      fields: [
        {
          id: 'lowercase',
          label: uiText('Convert to lowercase'),
          type: 'checkbox',
          defaultValue: 'true',
          validate: (_value, values) =>
            boolValue(values.lowercase) || boolValue(values.hyphens) || boolValue(values.umlauts) ? null : uiText('Select at least one normalization.'),
        },
        {
          id: 'hyphens',
          label: uiText('Replace spaces with hyphens'),
          type: 'checkbox',
          defaultValue: 'true',
        },
        {
          id: 'umlauts',
          label: uiText('Replace German umlauts'),
          helperText: 'ä → ae, ö → oe, ü → ue, ß → ss',
          type: 'checkbox',
          defaultValue: 'true',
        },
      ],
      contextItems: [{ label: uiText('Selected entries'), value: String(getTopLevelEntries(entries).length) }],
      irreversible: false,
      consequences: uiText('Existing files and folders will not be overwritten.'),
      confirmLabel: uiText('Normalize names'),
      onSubmit: async (values) => {
        const moves = normalizeNameMoves(entries, {
          lowercase: boolValue(values.lowercase),
          hyphenateSpaces: boolValue(values.hyphens),
          replaceUmlauts: boolValue(values.umlauts),
        });
        await executeNameMoves(entries, moves, uiText('Selected names normalized.'));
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
      setToast({ msg: uiText('No selected files need to be sorted.'), isError: true });
      return;
    }
    const destinationFolders = [...new Set(moves.map((move) => parentPath(move.targetPath)))];
    setConfirmDialog({
      variant: 'confirm',
      title: uiText('Sort files by type?'),
      message: uiText('{0} will be moved into type folders.', formatCount(moves.length, 'file')),
      contextItems: [
        { label: uiText('Files'), value: String(moves.length) },
        { label: uiText('Target folders'), value: destinationFolders.join(', ') },
      ],
      irreversible: false,
      consequences: uiText('Missing images, documents, audio, video, archives, or other folders will be created.'),
      confirmLabel: uiText('Sort files'),
      onConfirm: async () => {
        const ok = await runMutation(
          () => gitClient.applyWorkingDirectoryMoves(moves, true, repoPath),
          [],
          moves.map((move) => move.sourcePath),
        );
        if (ok) setToast({ msg: uiText('{0} sorted by type.', formatCount(moves.length, 'file')), isError: false });
      },
    });
  };

  const cleanEmptyFolders = async (entries: WorkingDirectoryEntryDto[]) => {
    const selectedFolders = entries.filter((entry) => entry.kind === 'directory').map((entry) => entry.path);
    const folderPaths = selectedFolders.includes('') ? [] : selectedFolders;
    const result = await gitClient.findEmptyWorkingDirectoryFolders(folderPaths, repoPath);
    if (!result.success) {
      setToast({ msg: result.error || uiText('Could not scan for empty folders.'), isError: true });
      return;
    }
    const emptyFolders = result.data || [];
    if (emptyFolders.length === 0) {
      setToast({ msg: uiText('No empty folders were found.'), isError: false });
      return;
    }
    const contextItems = emptyFolders.slice(0, 10).map((folderPath) => ({ label: uiText('Empty folder'), value: folderPath }));
    if (emptyFolders.length > contextItems.length)
      contextItems.push({ label: uiText('More'), value: uiText('{0} additional folders', emptyFolders.length - contextItems.length) });
    setConfirmDialog({
      variant: 'danger',
      title: uiText('Delete {0}?', formatCount(emptyFolders.length, 'empty folder')),
      message: uiText('Only folders that are still empty when you confirm will be removed.'),
      contextItems,
      irreversible: true,
      consequences: uiText('The backend rechecks every folder and never recursively deletes files.'),
      confirmLabel: uiText('Delete empty folders'),
      onConfirm: async () => {
        const ok = await runMutation(() => gitClient.deleteEmptyWorkingDirectoryFolders(emptyFolders, repoPath), emptyFolders, emptyFolders);
        if (ok) setToast({ msg: uiText('{0} deleted.', formatCount(emptyFolders.length, 'empty folder')), isError: false });
      },
    });
  };

  const addToGitignore = (entries: WorkingDirectoryEntryDto[]) =>
    setInputDialog({
      title: uiText('Add to .gitignore'),
      message: uiText('Create ignore rules for {0}.', formatCount(entries.length, 'selected entry', 'selected entries')),
      fields: [
        {
          id: 'mode',
          label: uiText('Rule type'),
          type: 'select',
          defaultValue: 'exact',
          options: [
            { value: 'exact', label: uiText('Exact selected paths') },
            { value: 'extensions', label: uiText('Selected file extensions (*.log)') },
          ],
        },
      ],
      contextItems: [{ label: uiText('Selected entries'), value: String(entries.length) }],
      irreversible: false,
      consequences: uiText('New rules are appended to .gitignore without duplicates. Files already tracked by Git remain tracked.'),
      confirmLabel: uiText('Add ignore rules'),
      onSubmit: async (values) => {
        const patterns = gitignorePatterns(entries, values.mode === 'extensions' ? 'extensions' : 'exact');
        if (patterns.length === 0) {
          setToast({ msg: uiText('The selection has no file extensions to ignore.'), isError: true });
          return;
        }
        const ok = await runMutation(async () => {
          for (const pattern of patterns) {
            const result = await gitClient.addIgnoreRule(pattern, repoPath);
            if (!result.success) return result;
          }
          return { success: true };
        });
        if (ok) setToast({ msg: uiText('{0} added or already present.', formatCount(patterns.length, 'ignore rule')), isError: false });
      },
    });

  const copyPaths = async (entries: WorkingDirectoryEntryDto[], absolute: boolean) => {
    const copied = await copyTextToClipboard(selectedPathText(entries, repoPath, absolute));
    setToast({
      msg: copied
        ? uiText(
            absolute
              ? entries.length === 1
                ? 'Absolute path copied.'
                : 'Absolute paths copied.'
              : entries.length === 1
                ? 'Relative path copied.'
                : 'Relative paths copied.',
          )
        : uiText('Could not copy the selected paths.'),
      isError: !copied,
    });
  };

  const createArchive = (entries: WorkingDirectoryEntryDto[]) => {
    const topLevelEntries = getTopLevelEntries(entries).filter((entry) => entry.path);
    const destinationFolder = commonEntryParent(topLevelEntries);
    const defaultBaseName = topLevelEntries.length === 1 ? basename(topLevelEntries[0].path).replace(/\.[^.]+$/, '') || 'archive' : 'selection';
    setInputDialog({
      title: uiText('Create ZIP archive'),
      message: uiText('Create an archive containing {0}.', formatCount(topLevelEntries.length, 'selected entry', 'selected entries')),
      fields: [
        {
          id: 'name',
          label: uiText('Archive name'),
          defaultValue: `${defaultBaseName}.zip`,
          required: true,
          validate: (value) => {
            const name = value.trim();
            if (!isEntryName(name)) return uiText('Enter a ZIP filename, not a path.');
            return name.toLowerCase().endsWith('.zip') ? null : uiText('The archive name must end with .zip.');
          },
        },
      ],
      contextItems: [{ label: uiText('Destination'), value: destinationFolder || uiText('Repository root') }],
      irreversible: false,
      consequences: uiText('The archive is created without external tools. Existing files are not overwritten.'),
      confirmLabel: uiText('Create archive'),
      onSubmit: async (values) => {
        const targetPath = joinPath(destinationFolder, values.name.trim());
        const ok = await runMutation(() =>
          gitClient.createWorkingDirectoryArchive(
            topLevelEntries.map((entry) => entry.path),
            targetPath,
            repoPath,
          ),
        );
        if (ok) setToast({ msg: uiText('Archive created: {0}', targetPath), isError: false });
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
