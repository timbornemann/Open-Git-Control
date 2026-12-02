import { useI18n } from '@/i18n';
import React from 'react';
import { Archive, CaseLower, Copy, FileCog, FolderInput, FolderSearch, ListTree, Pencil, RotateCcw, ShieldPlus } from 'lucide-react';
import type { WorkingDirectoryEntryDto } from '@/shared/ipc/contracts/git';
import type { WorkingDirectoryToolActions } from './workingDirectoryToolActions';

type Props = {
  entries: WorkingDirectoryEntryDto[];
  actions: WorkingDirectoryToolActions;
  onClose: () => void;
};

export const WorkingDirectoryToolsMenu: React.FC<Props> = ({ entries, actions, onClose }) => {
  const { t } = useI18n();
  const hasRoot = entries.some((entry) => !entry.path);
  const allFiles = entries.every((entry) => entry.kind === 'file');
  const hasDirectory = entries.some((entry) => entry.kind === 'directory');
  const run = (action: (selected: WorkingDirectoryEntryDto[]) => void) => {
    onClose();
    action(entries);
  };

  return (
    <>
      <div className="working-tree-context-menu__separator" />
      {!hasRoot && (
        <>
          <button type="button" className="working-tree-context-menu__item" onClick={() => run((selected) => void actions.moveTo(selected))}>
            <FolderInput size={14} />
            <span>{t('ui.workingDirectoryToolsMenu.moveTo')}</span>
          </button>
          <button type="button" className="working-tree-context-menu__item" onClick={() => run((selected) => void actions.copyPaths(selected, false))}>
            <Copy size={14} />
            <span>{t('ui.workingDirectoryToolsMenu.copyRelativePathCount', { count: entries.length })}</span>
          </button>
          <button type="button" className="working-tree-context-menu__item" onClick={() => run((selected) => void actions.copyPaths(selected, true))}>
            <Copy size={14} />
            <span>{t('ui.workingDirectoryToolsMenu.copyAbsolutePathCount', { count: entries.length })}</span>
          </button>
          <button type="button" className="working-tree-context-menu__item" onClick={() => run(actions.addAffixes)}>
            <Pencil size={14} />
            <span>{t('ui.workingDirectoryToolsMenu.addPrefixSuffix')}</span>
          </button>
          <button type="button" className="working-tree-context-menu__item" onClick={() => run(actions.removeAffixes)}>
            <RotateCcw size={14} />
            <span>{t('ui.workingDirectoryToolsMenu.removePrefixSuffix')}</span>
          </button>
          {allFiles && (
            <button type="button" className="working-tree-context-menu__item" onClick={() => run(actions.changeExtension)}>
              <FileCog size={14} />
              <span>{t('ui.workingDirectoryToolsMenu.changeFileExtension')}</span>
            </button>
          )}
          <button type="button" className="working-tree-context-menu__item" onClick={() => run(actions.normalizeNames)}>
            <CaseLower size={14} />
            <span>{t('ui.workingDirectoryToolsMenu.normalizeNameCount', { count: entries.length })}</span>
          </button>
        </>
      )}
      <button type="button" className="working-tree-context-menu__item" onClick={() => run((selected) => void actions.sortFilesByType(selected))}>
        <ListTree size={14} />
        <span>{t('ui.workingDirectoryToolsMenu.sortFilesByType')}</span>
      </button>
      {hasDirectory && (
        <button type="button" className="working-tree-context-menu__item" onClick={() => run((selected) => void actions.cleanEmptyFolders(selected))}>
          <FolderSearch size={14} />
          <span>{t('ui.workingDirectoryToolsMenu.cleanEmptyFolders')}</span>
        </button>
      )}
      {!hasRoot && (
        <>
          <button type="button" className="working-tree-context-menu__item" onClick={() => run(actions.addToGitignore)}>
            <ShieldPlus size={14} />
            <span>{t('ui.workingDirectoryToolsMenu.addToGitignore')}</span>
          </button>
          <button type="button" className="working-tree-context-menu__item" onClick={() => run(actions.createArchive)}>
            <Archive size={14} />
            <span>{t('ui.workingDirectoryToolsMenu.createZipArchive')}</span>
          </button>
        </>
      )}
    </>
  );
};
