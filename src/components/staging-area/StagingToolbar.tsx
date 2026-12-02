import { useI18n } from '@/i18n';
import { Plus } from 'lucide-react';

type StagingToolbarProps = {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  onStageAll: () => void;
  canStageAll: boolean;
  hasConflicts: boolean;
};

export const StagingToolbar: React.FC<StagingToolbarProps> = ({ searchQuery, setSearchQuery, onStageAll, canStageAll, hasConflicts }) => {
  const { t } = useI18n();
  const searchLabel = t('ui.stagingToolbar.searchFilesOrFolders');

  return (
    <div className="staging-toolbar">
      <div className="staging-search-row">
        <input
          type="search"
          data-tutorial="staging-search"
          className="staging-search-input"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder={searchLabel}
          aria-label={searchLabel}
        />
        <button
          data-tutorial="stage-repository"
          className="staging-tool-btn staging-stage-all"
          onClick={onStageAll}
          disabled={!canStageAll}
          title={
            hasConflicts ? t('ui.stagingToolbar.resolveAllConflictsBeforeStagingTheWhole') : t('ui.stagingToolbar.stageEveryModifiedDeletedAndUntrackedFile')
          }
        >
          <Plus size={14} aria-hidden="true" />
          <span>{t('ui.stagingToolbar.stageWholeRepository')}</span>
        </button>
      </div>
    </div>
  );
};
