import { useEffect, useRef, useState } from 'react';
import { DialogFrame } from '@/components/DialogFrame';
import { DialogContext, DialogImpact, DialogMessage } from '@/components/DialogSections';
import { useI18n } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import type { CommitMessageEditInspection, CommitMessageEditPhase, CommitMessageEditResult } from '@/shared/ipc/commitMessageEdit';
import { commitEditBlockText, commitEditErrorText, commitEditPhaseText } from './commitMessageEditText';

type Props = { repoPath: string; commitHash: string; onClose: () => void; onSaved: (result: CommitMessageEditResult) => void };

export function CommitMessageEditDialog({ repoPath, commitHash, onClose, onSaved }: Props) {
  const { t } = useI18n();
  const [inspection, setInspection] = useState<CommitMessageEditInspection | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<CommitMessageEditPhase>('checking');
  const [cancelling, setCancelling] = useState(false);
  const operation = useRef<string | null>(null);
  const generation = useRef(0);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const current = ++generation.current;
    setInspection(null);
    setLoading(true);
    setError('');
    void gitClient
      .inspectCommitMessageEdit({ repoPath, commitHash })
      .then((result) => {
        if (generation.current !== current) return;
        if (!result.success) {
          setError(result.error);
          return;
        }
        setInspection(result.data);
        setTitle(result.data.title);
        setDescription(result.data.description);
      })
      .catch((failure: unknown) => {
        if (generation.current === current) setError(failure instanceof Error ? failure.message : String(failure));
      })
      .finally(() => {
        if (generation.current === current) setLoading(false);
      });
    return () => {
      generation.current = current + 1;
      if (operation.current) void gitClient.cancelCommitMessageEdit(operation.current).catch(() => {});
    };
  }, [repoPath, commitHash]);

  useEffect(
    () =>
      gitClient.onCommitMessageEditProgress((event) => {
        if (event.id !== operation.current || event.status !== 'progress') return;
        if (['checking', 'remotes', 'rewriting', 'verifying', 'publishing', 'cleanup'].includes(event.message || ''))
          setPhase(event.message as CommitMessageEditPhase);
      }),
    [],
  );

  useEffect(() => {
    if (inspection && !inspection.blockReason) titleRef.current?.focus();
  }, [inspection]);

  const unchanged = inspection && title === inspection.title && description === inspection.description;
  const disabled = loading || busy || !inspection || Boolean(inspection.blockReason) || !title.trim() || Boolean(unchanged);
  const submit = async () => {
    if (disabled || operation.current || !inspection) return;
    const current = generation.current;
    const operationId = crypto.randomUUID();
    operation.current = operationId;
    setBusy(true);
    setCancelling(false);
    setPhase('checking');
    setError('');
    try {
      const result = await gitClient.rewordCommitMessage({
        repoPath,
        commitHash,
        operationId,
        expectedHead: inspection.expectedHead,
        expectedBranch: inspection.expectedBranch,
        title,
        description,
      });
      if (generation.current !== current) return;
      if (!result.success) {
        setError(commitEditErrorText(result.error, t, result.cancelled === true, result.block));
        return;
      }
      onSaved(result.data);
    } catch (failure) {
      if (generation.current === current) setError(commitEditErrorText(failure instanceof Error ? failure.message : String(failure), t));
    } finally {
      operation.current = null;
      if (generation.current === current) {
        setBusy(false);
        setCancelling(false);
      }
    }
  };
  const cancel = () => {
    if (!operation.current) {
      onClose();
      return;
    }
    if (phase === 'publishing' || phase === 'cleanup' || cancelling) return;
    setCancelling(true);
    void gitClient.cancelCommitMessageEdit(operation.current).catch((failure: unknown) => {
      setError(failure instanceof Error ? failure.message : String(failure));
      setCancelling(false);
    });
  };

  return (
    <DialogFrame
      open
      title={t('ui.commitMessageEditDialog.editCommitMessage')}
      className="dialog-decision"
      onClose={cancel}
      onConfirm={() => void submit()}
      onEnter={() => void submit()}
      confirmDisabled={disabled}
      closeOnBackdrop={!busy}
      confirmLabel={t('ui.commitMessageEditDialog.applyChange')}
      cancelLabel={cancelling ? t('ui.commitMessageEditDialog.cancelling') : undefined}
      initialFocusRef={titleRef}
    >
      {loading && (
        <p role="status" className="dialog-message">
          {t('ui.commitMessageEditDialog.checkingCommitAndRepository')}
        </p>
      )}
      {inspection && (
        <>
          <DialogContext
            tutorialTarget="reword-context"
            items={[
              {
                label: t('ui.commitMessageEditDialog.branch'),
                value: inspection.expectedBranch.replace(/^refs\/heads\//, '') || t('utils.display.noValue'),
                tutorialTarget: 'reword-branch',
              },
              { label: t('ui.commitMessageEditDialog.commit'), value: commitHash.slice(0, 12), tutorialTarget: 'reword-commit' },
              {
                label: t('ui.commitMessageEditDialog.followingCommits'),
                value: inspection.commitCount ? String(inspection.commitCount - 1) : t('utils.display.noValue'),
                tutorialTarget: 'reword-following',
              },
            ]}
          />
          <div data-tutorial="reword-impact">
            <DialogImpact irreversible={false} consequences={t('ui.commitMessageEditDialog.thisCommitAndItsDescendantsReceiveNew')} />
          </div>
          {inspection.signedCommitCount > 0 && (
            <DialogMessage danger>{t('ui.commitMessageEditDialog.signedCommitsWarning', { count: inspection.signedCommitCount })}</DialogMessage>
          )}
          <div className="dialog-inputs">
            <label className="dialog-field">
              <span>{t('ui.commitMessageEditDialog.title')}</span>
              <input
                ref={titleRef}
                data-tutorial="reword-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                disabled={busy || Boolean(inspection.blockReason)}
                maxLength={100_000}
              />
            </label>
            <label className="dialog-field">
              <span>{t('ui.common.description')}</span>
              <textarea
                rows={6}
                data-tutorial="reword-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                disabled={busy || Boolean(inspection.blockReason)}
                maxLength={100_000}
              />
            </label>
          </div>
          {inspection.blockReason && (
            <div role="alert" className="dialog-validation" data-tutorial="reword-block" data-block-reason={inspection.blockReason}>
              {commitEditBlockText(inspection.blockReason, t)}
              {inspection.blockDetail && <p>{inspection.blockDetail}</p>}
            </div>
          )}
        </>
      )}
      {busy && (
        <p role="status" className="dialog-message">
          {commitEditPhaseText(phase, t)}
        </p>
      )}
      {error && (
        <div role="alert" className="dialog-validation">
          {error}
        </div>
      )}
    </DialogFrame>
  );
}
