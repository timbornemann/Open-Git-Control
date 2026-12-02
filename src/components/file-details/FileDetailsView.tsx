import { useLayoutEffect, useRef, type ComponentProps } from 'react';
import { Copy, ExternalLink, FileCode, FolderOpen, History, List, X } from 'lucide-react';
import { BlamePanel } from '@/components/file-details/BlamePanel';
import { FileHistoryPanel } from '@/components/file-details/FileHistoryPanel';
import { useAppToast } from '@/hooks/useAppToast';
import { useI18n } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import type { RepositoryPathOpenActionDto } from '@/shared/ipc/contracts/git';
import { copyTextToClipboard } from '@/utils/clipboard';
import type { CommitFileDetail } from '@/utils/gitParsing';
import './fileDetails.css';

export type FileDetailsTab = 'history' | 'blame';

type Props = {
  repoPath: string | null;
  file: CommitFileDetail;
  identity: string;
  revision: string;
  revisionTitle?: string;
  activeTab: FileDetailsTab;
  setActiveTab: (tab: FileDetailsTab) => void;
  history: Omit<ComponentProps<typeof FileHistoryPanel>, 'onSelectCommit'>;
  blame: Omit<ComponentProps<typeof BlamePanel>, 'onSelectCommit'>;
  onSelectCommit?: (hash: string, path?: string) => void;
  onClose?: () => void;
};

export function FileDetailsView({
  repoPath,
  file: selectedFile,
  identity,
  revision,
  revisionTitle,
  activeTab,
  setActiveTab,
  history,
  blame,
  onSelectCommit,
  onClose,
}: Props) {
  const { t } = useI18n();
  const showToast = useAppToast();
  const scrollRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [repoPath, identity, selectedFile.path, activeTab]);

  const lastSlash = selectedFile.path.lastIndexOf('/');
  const fileName = selectedFile.path.slice(lastSlash + 1);
  const directory = lastSlash >= 0 ? selectedFile.path.slice(0, lastSlash) : t('ui.fileDetailsView.repositoryRoot');
  const status = selectedFile.status[0];
  const statusLabels: Record<string, string> = {
    A: t('ui.fileDetailsView.added'),
    M: t('ui.fileDetailsView.modified'),
    D: t('ui.fileDetailsView.deleted'),
    R: t('ui.fileDetailsView.renamed'),
    C: t('ui.fileDetailsView.copied'),
    T: t('ui.fileDetailsView.fileTypeChanged'),
    '?': t('ui.fileDetailsView.untracked'),
  };
  const statusColor = status === 'A' ? 'success' : status === 'D' ? 'danger' : status === 'M' ? 'warning' : 'untracked';
  const historyLabel = t('generated.components.commitdetails.history_83156612');

  const copyPath = async () => {
    const copied = await copyTextToClipboard(selectedFile.path);
    showToast(copied ? t('ui.fileDetailsView.filePathCopied') : t('ui.fileDetailsView.couldNotCopyTheFilePath'), !copied);
  };

  const handleRepositoryPathAction = async (action: RepositoryPathOpenActionDto) => {
    if (!repoPath || !gitClient.isAvailable()) return;
    try {
      const result = await gitClient.openRepositoryPath({ path: selectedFile.path, action, repoPath });
      if (!result.success) showToast(result.error || t('ui.fileDetailsView.theFilePathCouldNotBeOpened'), true);
    } catch (error) {
      showToast(error instanceof Error ? error.message : t('ui.fileDetailsView.theFilePathCouldNotBeOpened'), true);
    }
  };

  return (
    <section className="commit-file-details" data-path={selectedFile.path} data-tab={activeTab} aria-label={t('ui.fileDetailsView.fileDetails')}>
      <div className="commit-file-details__summary">
        <div className="commit-file-details__header">
          <div className="commit-file-details__identity" title={selectedFile.path}>
            <FileCode size={18} className="commit-file-details__file-icon" aria-hidden="true" />
            <div className="commit-file-details__location">
              <h5 className="commit-file-details__name">{fileName}</h5>
              <div className="commit-file-details__path">{directory}</div>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => void copyPath()}
            title={t('ui.fileDetailsView.copyFilePath')}
            aria-label={t('ui.fileDetailsView.copyFilePath')}
          >
            <Copy size={13} aria-hidden="true" />
          </button>
          {onClose && (
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              title={t('ui.fileDetailsView.closeFileDetails')}
              aria-label={t('ui.fileDetailsView.closeFileDetails')}
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="commit-file-details__metadata">
          <span className="commit-file-details__status" style={{ color: `var(--status-${statusColor})` }}>
            {statusLabels[status] || t('ui.fileDetailsView.modified')}
          </span>
          <span className="commit-file-details__revision" title={revisionTitle}>
            {revision}
          </span>
        </div>
        {selectedFile.oldPath && (
          <div className="commit-file-details__previous-path">
            <span>{t('ui.fileDetailsView.previously')}</span> <code title={selectedFile.oldPath}>{selectedFile.oldPath}</code>
          </div>
        )}
        <div className="commit-file-details__actions" role="group" aria-label={t('ui.fileDetailsView.fileActions')}>
          <button
            type="button"
            className="staging-tool-btn"
            onClick={() => void handleRepositoryPathAction('reveal')}
            title={t('ui.fileDetailsView.showTheCurrentFileInTheFile')}
          >
            <FolderOpen size={13} aria-hidden="true" />
            {t('ui.fileDetailsView.showInFolder')}
          </button>
          <button
            type="button"
            className="staging-tool-btn"
            onClick={() => void handleRepositoryPathAction('open')}
            title={t('ui.fileDetailsView.openTheCurrentFileInTheDefault')}
          >
            <ExternalLink size={13} aria-hidden="true" />
            {t('ui.common.open')}
          </button>
          <button
            type="button"
            className="staging-tool-btn"
            onClick={() => void handleRepositoryPathAction('openWith')}
            title={t('ui.fileDetailsView.chooseAnApplicationToOpenTheCurrent')}
          >
            {t('ui.fileDetailsView.openWith')}
          </button>
        </div>
        <div className="commit-file-details__tabs" role="group" aria-label={t('ui.fileDetailsView.fileDetailsView')}>
          <button
            type="button"
            className={`commit-file-details__tab${activeTab === 'history' ? ' is-active' : ''}`}
            data-detail-tab="history"
            aria-pressed={activeTab === 'history'}
            onClick={() => setActiveTab('history')}
          >
            <History size={14} aria-hidden="true" />
            {historyLabel}
          </button>
          <button
            type="button"
            className={`commit-file-details__tab${activeTab === 'blame' ? ' is-active' : ''}`}
            data-detail-tab="blame"
            aria-pressed={activeTab === 'blame'}
            onClick={() => setActiveTab('blame')}
          >
            <List size={14} aria-hidden="true" />
            {t('ui.fileDetailsView.blame')}
          </button>
        </div>
      </div>
      <div
        ref={scrollRef}
        className="commit-file-details__content"
        role="region"
        aria-label={activeTab === 'history' ? historyLabel : t('ui.fileDetailsView.blame2')}
        tabIndex={0}
      >
        {activeTab === 'history' && <FileHistoryPanel {...history} onSelectCommit={onSelectCommit} />}
        {activeTab === 'blame' && <BlamePanel {...blame} onSelectCommit={onSelectCommit} />}
      </div>
    </section>
  );
}
