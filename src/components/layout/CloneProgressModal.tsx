import React from 'react';
import { DialogFrame } from '@/components/DialogFrame';
import { DialogContext } from '@/components/DialogSections';
import { useI18n } from '@/i18n';
import { GitTransferProgressPanel } from './GitTransferProgressPanel';

type Props = {
  isCloning: boolean;
  cloneRepoName: string | null;
  cloneFinished: boolean;
  cloneError: string | null;
  cloneLog: string[];
  onClose: () => void;
};

export const CloneProgressModal: React.FC<Props> = ({ isCloning, cloneRepoName, cloneFinished, cloneError, cloneLog, onClose }) => {
  const { t } = useI18n();

  if (!isCloning && !cloneFinished && !cloneError) return null;

  const isRunning = isCloning && !cloneFinished && !cloneError;

  return (
    <DialogFrame
      open
      title={t('generated.components.layout.cloneprogressmodal.clone_repository_25099131')}
      className="dialog-decision clone-progress-dialog"
      onClose={() => {
        if (!isCloning) onClose();
      }}
      closeOnBackdrop={false}
      cancelLabel={t('ui.common.close')}
      cancelDisabled={isCloning}
      focusCancel={!isCloning}
    >
      {cloneRepoName && <DialogContext items={[{ label: t('ui.common.repository'), value: cloneRepoName }]} />}
      <GitTransferProgressPanel
        lines={cloneLog}
        isRunning={isRunning}
        isComplete={cloneFinished}
        error={cloneError}
        emptyText={t('generated.components.layout.cloneprogressmodal.starting_clone_process_cdb1450a')}
      />
    </DialogFrame>
  );
};
