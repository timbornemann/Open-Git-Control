import { useLayoutEffect } from 'react';
import { DialogFrame } from '@/components/DialogFrame';
import { useI18n } from '@/i18n';
import { finishGitIdentitySetup, setGitIdentityRepository, useGitIdentityStore } from '@/app/state/gitIdentityStore';
import { GitIdentityFields } from './GitIdentityFields';
import { useGitIdentityForm } from './useGitIdentityForm';
import type { GitIdentityStatus } from '@/shared/ipc/gitIdentity';

function IdentitySetup({ id, repoPath, status }: { id: number; repoPath: string; status: GitIdentityStatus }) {
  const { t } = useI18n();
  const form = useGitIdentityForm(repoPath, status);
  const save = async () => {
    if (await form.save(true)) finishGitIdentitySetup(id, true);
  };
  return (
    <DialogFrame
      open
      title={t('ui.gitIdentityDialog.setUpGitCommitIdentity')}
      closeOnBackdrop={false}
      onClose={() => {
        if (!form.saving) finishGitIdentitySetup(id, false);
      }}
      onConfirm={() => void save()}
      confirmDisabled={!form.canSave}
      confirmLabel={form.saving ? t('ui.gitIdentityDialog.saving') : t('ui.gitIdentityDialog.saveAndContinue')}
      cancelLabel={t('ui.common.cancel')}
    >
      <GitIdentityFields form={form} repoPath={repoPath} />
    </DialogFrame>
  );
}

export function GitIdentityDialog({ activeRepo }: { activeRepo: string | null }) {
  const request = useGitIdentityStore((state) => state.request);
  useLayoutEffect(() => {
    setGitIdentityRepository(activeRepo);
  }, [activeRepo]);
  return request ? <IdentitySetup key={request.id} id={request.id} repoPath={request.repoPath} status={request.status} /> : null;
}
