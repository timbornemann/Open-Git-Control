import { useCallback, type Dispatch, type SetStateAction } from 'react';
import type { InputDialogState } from '@/app/state/contracts';
import { hostingClient } from '@/services/hostingClient';
import { deriveRepoNameFromCloneSource, isCloneSourceLikelyRemote } from './repoWorkflowUtils';
import type { TranslationVariables } from '@/i18n';
import type { HostingConnection } from '@/types/hostingDtos';

type Params = {
  cloneRepository: (source: string, options: { repoName: string; targetName?: string; connectionId?: string }) => Promise<boolean>;
  setInputDialog: Dispatch<SetStateAction<InputDialogState | null>>;
  setGitActionToast: (toast: { msg: string; isError: boolean }) => void;
  t: (key: string, variables?: TranslationVariables) => string;
};

export const useRepositoryCreationWorkflow = ({ cloneRepository, setInputDialog, setGitActionToast, t }: Params) => {
  const handleCloneByUrl = useCallback(async () => {
    let accounts: HostingConnection[] = [];
    try {
      accounts = (await hostingClient.request('connections', undefined)).filter((account) => account.authenticated);
    } catch (error) {
      setGitActionToast({ msg: error instanceof Error ? error.message : String(error), isError: true });
    }
    setInputDialog({
      title: t('generated.components.sidebar.repolist.clone_repository_from_url_b2415d88'),
      message: t('generated.components.layout.useappstate.enter_an_http_https_or_ssh_url_and_choose_a_target_direc_4e24ef1b'),
      fields: [
        {
          id: 'cloneSource',
          label: t('generated.components.layout.useappstate.clone_url_449646ea'),
          placeholder: t('ui.inputExamples.cloneUrl'),
          required: true,
          validate: (value) =>
            !value.trim() || isCloneSourceLikelyRemote(value.trim()) ? null : t('ui.useRepositoryCreationWorkflow.enterAnHttpHttpsOrSshUrl'),
        },
        {
          id: 'connectionId',
          label: t('ui.useRepositoryCreationWorkflow.hostingAccount'),
          type: 'select',
          defaultValue: '',
          options: [
            { value: '', label: t('ui.useRepositoryCreationWorkflow.sshSystemGitCredentials') },
            ...accounts.map((account) => ({ value: account.id, label: `${account.label} · ${account.username ?? account.baseUrl}` })),
          ],
        },
        {
          id: 'targetName',
          label: t('generated.components.layout.useappstate.folder_name_optional_bcb3f976'),
          placeholder: t('generated.components.layout.useappstate.default_name_from_url_3a3ad316'),
          required: false,
        },
      ],
      contextItems: [],
      irreversible: false,
      consequences: t('generated.components.layout.useappstate.a_target_folder_will_be_created_and_the_repository_will_c295fbf1'),
      confirmLabel: t('generated.components.layout.useappstate.clone_6a063226'),
      onSubmit: async (values) => {
        const source = String(values.cloneSource || '').trim();
        if (!isCloneSourceLikelyRemote(source)) return;
        const cloned = await cloneRepository(source, {
          repoName: deriveRepoNameFromCloneSource(source, t('generated.components.layout.cloneprogressmodal.repository_3c2e75cb')),
          targetName: values.targetName?.trim() || undefined,
          connectionId: values.connectionId || undefined,
        });
        if (cloned) setGitActionToast({ msg: t('generated.components.layout.useappstate.repository_cloned_successfully_7b3b2cd9'), isError: false });
      },
    });
  }, [cloneRepository, setGitActionToast, setInputDialog, t]);
  return { handleCloneByUrl };
};
