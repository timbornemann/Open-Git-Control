import { requestSecretScanAllowlistEditor } from '@/components/repository-security/secretScanAllowlistNavigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { AppSettingsDto } from '@/types/appDtos';
import type { AiGeneratedCommitMessageDto } from '@/types/aiDtos';
import type { ToastMessage } from '@/types/git';
import { useI18n } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import { freshRead } from '@/data/clientCache';
import { readCurrentResource } from '@/data/readCurrentResource';
import { gitErrorToast } from '@/utils/gitErrorToast';
import { addSecretScanFindingPaths } from '@/services/repositorySecretScanAllowlistClient';
import { SECRET_SCAN_ALLOWLIST_PATH } from '@/types/repositorySecretScanAllowlist';
import type { ConfirmDialogState } from '@/components/layout/layoutTypes';
import type { GitStatusWithConflicts } from './types';
import { getCommitFormDraft } from './commitFormDraft';
import { splitCommitMessage } from './commitSubject';
import { useCommitMessageDraft } from './useCommitMessageDraft';
import type { SettingsUpdateHandler } from '@/components/layout/settings/SettingsSectionPrimitives';

type Params = {
  repoPath: string | null;
  status: GitStatusWithConflicts | null;
  setToast: (msg: ToastMessage | null) => void;
  refresh: () => Promise<void>;
  onRepoChanged?: () => void;
  onCommitsCreated?: () => void;
  settings: AppSettingsDto;
  setConfirmDialog: Dispatch<SetStateAction<ConfirmDialogState | null>>;
  onUpdateSettings: SettingsUpdateHandler;
};

export const useCommitForm = ({ repoPath, status, setToast, refresh, onRepoChanged, onCommitsCreated, settings, setConfirmDialog }: Params) => {
  const { t } = useI18n();
  const { commitMsg, commitDescription, commitSubject, setCommitMsg, setCommitDescription, setCommitSubject, clearCommittedDraft, updateDraft } =
    useCommitMessageDraft(repoPath, settings.commitTemplate);
  const [amendCommit, setAmendEnabled] = useState(false);
  const amendReadIdRef = useRef(0);
  const [signoffCommit, setSignoffCommit] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const isCommittingRef = useRef(false);
  const repoGenerationRef = useRef(0);
  const nextCommitOperationIdRef = useRef(0);
  const activeCommitOperationIdRef = useRef<number | null>(null);
  const isSecretScanInProgressRef = useRef(false);
  const nextSecretScanOperationIdRef = useRef(0);
  const activeSecretScanOperationIdRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    repoGenerationRef.current += 1;
    activeCommitOperationIdRef.current = null;
    activeSecretScanOperationIdRef.current = null;
    isSecretScanInProgressRef.current = false;
    isCommittingRef.current = false;
    setIsCommitting(false);
    setAmendEnabled(false);
    return () => {
      amendReadIdRef.current += 1;
    };
  }, [repoPath]);

  useEffect(() => {
    setSignoffCommit(Boolean(settings.commitSignoffByDefault));
  }, [settings.commitSignoffByDefault]);

  const setAmendCommit = useCallback(
    (enabled: boolean) => {
      const readId = ++amendReadIdRef.current;
      setAmendEnabled(enabled);
      if (!enabled || !repoPath || !gitClient.isAvailable()) return;
      const currentDraft = () => getCommitFormDraft(repoPath, settings.commitTemplate);
      const draftAtActivation = currentDraft();
      const isCurrent = () => amendReadIdRef.current === readId && currentDraft() === draftAtActivation;
      const readHeadMessage = () => gitClient.runGitCommandForRepo(repoPath, 'show', '--format=%B', '-s', 'HEAD');
      // Activation needs the current HEAD even after an external checkout. After
      // invalidation, an active form can share the replacement read with other consumers.
      void freshRead(() => readCurrentResource(readHeadMessage, isCurrent))
        .then((result) => {
          if (!isCurrent() || !result?.success || typeof result.data !== 'string') return;
          const { title, description } = splitCommitMessage(result.data);
          setCommitMsg(title);
          setCommitDescription(description);
        })
        .catch(() => {
          // Prefilling is optional. Keep the existing draft on a read failure.
        });
    },
    [repoPath, settings.commitTemplate, setCommitDescription, setCommitMsg],
  );

  const captureMessageTarget = useCallback(() => {
    const draft = getCommitFormDraft(repoPath, settings.commitTemplate);
    const amendId = amendReadIdRef.current;
    return (message: AiGeneratedCommitMessageDto) => {
      if (amendId === amendReadIdRef.current && getCommitFormDraft(repoPath, settings.commitTemplate) === draft)
        updateDraft({ commitMsg: message.title, commitDescription: message.description });
    };
  }, [repoPath, settings.commitTemplate, updateDraft]);

  const commitPreparedChanges = useCallback(async () => {
    if (isCommittingRef.current || !repoPath || !commitMsg.trim() || !gitClient.isAvailable() || !status) return;

    if (status.conflicts.length > 0) {
      setToast({ msg: t('generated.components.staging_area.useaicommit.please_resolve_all_conflicts_first_9e29c688'), isError: true });
      return;
    }

    if (status.staged.length === 0 && !amendCommit) {
      setToast({ msg: t('generated.components.staging_area.usecommitform.please_stage_files_first_51f233fa'), isError: true });
      return;
    }

    const repoAtStart = repoPath;
    const repoGeneration = repoGenerationRef.current;
    const operationId = ++nextCommitOperationIdRef.current;
    const isCurrentOperation = () => repoGenerationRef.current === repoGeneration && activeCommitOperationIdRef.current === operationId;
    activeCommitOperationIdRef.current = operationId;
    isCommittingRef.current = true;
    setIsCommitting(true);
    try {
      const title = commitMsg.trim();
      const description = commitDescription.trim();
      const r = await gitClient.createCommit({
        repoPath: repoAtStart,
        title,
        description,
        amend: amendCommit,
        signoff: signoffCommit,
      });
      if (r.success) {
        clearCommittedDraft(repoAtStart, isCurrentOperation());
        if (!isCurrentOperation()) return;
        setAmendCommit(false);
        if (onCommitsCreated) onCommitsCreated();
        else if (onRepoChanged) onRepoChanged();
        await refresh();
      } else {
        if (isCurrentOperation()) {
          setToast(gitErrorToast(r, t('generated.components.staging_area.usecommitform.commit_failed_5c16676c')));
        }
      }
    } catch (e: any) {
      if (isCurrentOperation()) setToast({ msg: e.message, isError: true });
    } finally {
      if (activeCommitOperationIdRef.current === operationId) {
        activeCommitOperationIdRef.current = null;
        isCommittingRef.current = false;
        if (repoGenerationRef.current === repoGeneration) setIsCommitting(false);
      }
    }
  }, [
    commitMsg,
    status,
    amendCommit,
    setAmendCommit,
    setToast,
    t,
    commitDescription,
    signoffCommit,
    repoPath,
    clearCommittedDraft,
    onCommitsCreated,
    onRepoChanged,
    refresh,
  ]);

  const addFindingsToAllowlist = useCallback(
    async (findings: { filePath: string }[], isCurrent: () => boolean = () => true) => {
      try {
        if (!repoPath || !isCurrent()) return false;
        await addSecretScanFindingPaths(repoPath, findings);
        if (!isCurrent()) return false;
        const staged = await gitClient.stagePaths([SECRET_SCAN_ALLOWLIST_PATH], repoPath);
        if (!isCurrent()) return false;
        if (!staged.success) throw new Error(staged.error || t('ui.useCommitForm.couldNotStageTheAllowlist'));
        await refresh();
        return isCurrent();
      } catch (error: unknown) {
        if (!isCurrent()) return false;
        setToast({
          msg: error instanceof Error ? error.message : t('ui.useCommitForm.couldNotSaveTheSecretScanAllowlist'),
          isError: true,
        });
        return false;
      }
    },
    [repoPath, refresh, setToast, t],
  );

  const handleCommit = useCallback(async (): Promise<void> => {
    if (isSecretScanInProgressRef.current || isCommittingRef.current || !repoPath || !commitMsg.trim() || !gitClient.isAvailable() || !status) return;

    if (status.conflicts.length > 0) {
      setToast({ msg: t('generated.components.staging_area.useaicommit.please_resolve_all_conflicts_first_9e29c688'), isError: true });
      return;
    }

    if (status.staged.length === 0 && !amendCommit) {
      setToast({ msg: t('generated.components.staging_area.usecommitform.please_stage_files_first_51f233fa'), isError: true });
      return;
    }

    const repoAtStart = repoPath;
    const repoGeneration = repoGenerationRef.current;
    const scanOperationId = ++nextSecretScanOperationIdRef.current;
    const isCurrentRepo = () => repoGenerationRef.current === repoGeneration;
    const isCurrentScan = () => isCurrentRepo() && activeSecretScanOperationIdRef.current === scanOperationId;
    activeSecretScanOperationIdRef.current = scanOperationId;
    isSecretScanInProgressRef.current = true;
    setIsCommitting(true);
    try {
      if (!(await gitClient.ensureCommitIdentity(repoAtStart)) || !isCurrentScan()) return;
      if (!settings.secretScanBeforeCommitEnabled) {
        await commitPreparedChanges();
        return;
      }
      const scan = await gitClient.scanCommitSecrets({ repoPath: repoAtStart });
      if (!isCurrentScan()) return;
      if (!scan.success) {
        setToast(gitErrorToast(scan, t('ui.useCommitForm.theSecretScanBeforeTheCommitFailed')));
        return;
      }

      const findings = scan.data.findings || [];
      if (findings.length === 0) {
        await commitPreparedChanges();
        return;
      }

      const continueCommit = async () => {
        if (!isCurrentRepo()) return;
        const approval = await gitClient.approveSecretScanCommit(repoAtStart);
        if (!isCurrentRepo()) return;
        if (!approval.success) {
          setToast({
            msg: t('ui.useCommitForm.theRepositoryStateChangedRunTheSecret'),
            isError: true,
          });
          return;
        }
        await commitPreparedChanges();
      };

      setConfirmDialog({
        variant: 'danger',
        title: t('ui.useCommitForm.potentialSecretsDetectedBeforeCommit'),
        message: t('ui.useCommitForm.findingsCountPotentialSecretHitSWereFound', { findingsCount: findings.length }),
        contextItems: findings.slice(0, 8).map((finding, index) => ({
          label: t('ui.useCommitForm.findingValue', { value: index + 1 }),
          value: `${finding.filePath}:${finding.lineNumber}  ${finding.contextLine}`,
        })),
        irreversible: true,
        consequences: t('ui.useCommitForm.reviewTheFilesBeforeCommittingAllowlistingA'),
        contextAction: {
          label: t('ui.useCommitForm.editAllowlist'),
          onClick: () => {
            if (isCurrentRepo()) requestSecretScanAllowlistEditor(repoAtStart);
          },
        },
        confirmLabel: t('ui.useCommitForm.commitAnyway'),
        secondaryActionLabel: t('ui.useCommitForm.allowlistFilesAndCommit'),
        secondaryActionVariant: 'default',
        onSecondaryAction: async () => {
          if (!isCurrentRepo() || !(await addFindingsToAllowlist(findings, isCurrentRepo)) || !isCurrentRepo()) return;
          await handleCommit();
        },
        onConfirm: continueCommit,
      });
    } catch (error: unknown) {
      if (!isCurrentScan()) return;
      setToast({
        msg: error instanceof Error ? error.message : t('ui.useCommitForm.theSecretScanBeforeTheCommitFailed'),
        isError: true,
      });
    } finally {
      if (activeSecretScanOperationIdRef.current === scanOperationId) {
        activeSecretScanOperationIdRef.current = null;
        isSecretScanInProgressRef.current = false;
        if (repoGenerationRef.current === repoGeneration && !isCommittingRef.current) setIsCommitting(false);
      }
    }
  }, [
    addFindingsToAllowlist,
    amendCommit,
    commitMsg,
    commitPreparedChanges,
    repoPath,
    setConfirmDialog,
    setToast,
    settings.secretScanBeforeCommitEnabled,
    status,
    t,
  ]);

  return {
    commitMsg,
    captureMessageTarget,
    setCommitMsg,
    commitSubject,
    setCommitSubject,
    commitDescription,
    setCommitDescription,
    amendCommit,
    setAmendCommit,
    signoffCommit,
    setSignoffCommit,
    isCommitting,
    handleCommit,
  };
};
