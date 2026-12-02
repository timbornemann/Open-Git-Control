import { FileDetailsView } from '@/components/file-details/FileDetailsView';
import { useI18n } from '@/i18n';
import type { useCommitDetailsData } from './useCommitDetailsData';

type Props = {
  repoPath: string | null;
  details: ReturnType<typeof useCommitDetailsData>;
  onSelectCommit?: (hash: string, path?: string) => void;
  onClose: () => void;
};

export function CommitFileDetails({ repoPath, details, onSelectCommit, onClose }: Props) {
  const { t } = useI18n();
  if (!details.selectedFile) return null;
  return (
    <FileDetailsView
      repoPath={repoPath}
      file={details.selectedFile}
      identity={details.normalizedHash}
      revision={t('ui.commitFileDetails.commitRevision', { hash: details.normalizedHash.slice(0, 8) })}
      revisionTitle={details.normalizedHash}
      activeTab={details.activeTab}
      setActiveTab={details.setActiveTab}
      onSelectCommit={onSelectCommit}
      onClose={onClose}
      history={{
        entries: details.historyEntries,
        loading: details.historyLoading,
        error: details.historyError,
        hasMore: details.historyHasMore,
        onLoadMore: details.loadMoreHistory,
        formatDate: details.formatDate,
        formatRelativeDate: details.formatRelativeDate,
        intro: t('ui.commitFileDetails.fileHistoryIncludingNewerCommitsSelectAn'),
        currentHash: details.normalizedHash,
      }}
      blame={{
        lines: details.blameLines,
        loading: details.blameLoading,
        error: details.blameError,
        hasMore: details.blameHasMore,
        intro: t('ui.commitFileDetails.lastChangeToEachLineInThis'),
        variant: 'detailed',
        formatBlameDate: details.formatBlameDate,
        onLoadMore: details.loadMoreBlame,
      }}
    />
  );
}
