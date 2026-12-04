import { useEffect, useLayoutEffect, useRef } from 'react';
import { useGitStore, useSettingsStore, useUIStore, useWorkflowStore } from '@/contexts/AppStateContext';
import { DialogFrame } from '@/components/DialogFrame';
import { useI18n } from '@/i18n';
import { useHostingState } from './hostingState';
import { useRemoteTransferDialogState } from './remoteTransferDialogState';
import { useRemoteTransferState } from './remoteTransferState';
import { RemoteTransferCoordinator, remoteTransferContextKey, type RemoteTransferContext } from './remoteTransferCoordinator';
import { RemoteTransferPanel } from './RemoteTransferPanel';
import { PushTransferReviewDialog } from './PushTransferReview';
import { RemoteTransferSelectionForm } from './RemoteTransferSelectionForm';
import { PushTransferResults } from './PushTransferResults';
import { useRemoteTransferNotifications } from './useRemoteTransferNotifications';
import './hosting.css';
import './remoteTransferDialogs.css';
import { gitWorkflowCommands } from '@/components/layout/workflows/gitWorkflowCommands';
import { normalizeRepoPathKey } from '@/utils/repoPath';

const isTransferRepository = (path: string, activeRepo: string | null) =>
  activeRepo !== null && normalizeRepoPathKey(path) === normalizeRepoPathKey(activeRepo);

/** Mounted once regardless of the selected repository subpage. */
export function RemoteTransferHost() {
  const { t, locale } = useI18n();
  const repoPath = useGitStore((state) => state.activeRepo);
  const branch = useGitStore((state) => state.currentBranch);
  const tags = useGitStore((state) => state.tags);
  const refresh = useGitStore((state) => state.triggerRefresh);
  const scanEnabled = useSettingsStore((state) => state.settings.secretScanBeforePushEnabled);
  const openRepoWorkspace = useGitStore((state) => state.onOpenRepoWorkspace);
  const onOpenConfiguration = useUIStore((state) => state.onOpenRemoteConfig);
  const onOpenAllowlist = useUIStore((state) => state.onOpenSecretScanAllowlist);
  const runGitCommand = useWorkflowStore((state) => state.runGitCommand);
  const connections = useHostingState((state) => state.connections);
  const accounts = JSON.stringify(connections.map(({ id, authenticated, username, userId, apiBaseUrl }) => [id, authenticated, username, userId, apiBaseUrl]));
  const context: RemoteTransferContext = { repoPath, branch, accounts, scanEnabled };
  const contextRevision = remoteTransferContextKey(context);
  const complete = useRef<(message: string, error: boolean) => void>(() => {});
  const environment = useRef({ context, refresh, t, onOpenConfiguration });
  useLayoutEffect(() => {
    environment.current = { context: { repoPath, branch, accounts, scanEnabled }, refresh, t, onOpenConfiguration };
  }, [repoPath, branch, accounts, scanEnabled, refresh, t, onOpenConfiguration]);
  const coordinatorRef = useRef<RemoteTransferCoordinator | null>(null);
  if (!coordinatorRef.current)
    coordinatorRef.current = new RemoteTransferCoordinator({
      getContext: () => environment.current.context,
      refresh: () => environment.current.refresh(),
      toast: (message, error) => complete.current(message, error),
      t: (key, variables) => environment.current.t(key, variables),
      openConfiguration: (path) => {
        if (isTransferRepository(path, environment.current.context.repoPath)) environment.current.onOpenConfiguration();
      },
    });
  const coordinator = coordinatorRef.current;
  complete.current = useRemoteTransferNotifications(coordinator, contextRevision, t, locale);
  useLayoutEffect(() => {
    coordinator.invalidate();
  }, [coordinator, contextRevision]);
  useEffect(() => () => coordinator.invalidate(), [coordinator]);
  const intent = useRemoteTransferDialogState((state) => state.dialog);
  const closeRequest = useRemoteTransferDialogState((state) => state.close);
  const cancelledRequest = useRemoteTransferDialogState((state) => state.cancelledRequest);
  useEffect(() => {
    if (!cancelledRequest) return;
    if (useRemoteTransferState.getState().intent?.requestId === cancelledRequest) coordinator.cancel();
    useRemoteTransferDialogState.getState().cancelRequest(null);
  }, [cancelledRequest, coordinator]);
  useEffect(() => {
    if (intent) {
      closeRequest();
      void coordinator.start(intent);
    }
  }, [intent, closeRequest, coordinator]);
  const state = useRemoteTransferState();
  const reviewingSecrets = state.phase === 'review' && Boolean(state.scan?.findings.length);
  const reviewingPull = state.phase === 'result' && Boolean(state.failedPull);
  const close = () => coordinator.close();
  const navigateFromTransfer = (navigate: (afterNavigation: () => void) => void) => {
    const transfer = state.intent;
    if (!transfer || !isTransferRepository(transfer.repoPath, repoPath)) return;
    navigate(() => {
      if (useRemoteTransferState.getState().intent === transfer) close();
    });
  };
  const openWorkspace = () => navigateFromTransfer(openRepoWorkspace);
  const openAllowlist = () => navigateFromTransfer(onOpenAllowlist);
  const openConfiguration = () => navigateFromTransfer(onOpenConfiguration);
  const approve = () => void coordinator.approve();
  const retryScan = () => void coordinator.retryScan();

  if (state.phase === 'selection') {
    const title =
      state.intent?.mode === 'push'
        ? t('ui.remoteTransferHost.pushTargets')
        : state.intent?.mode === 'pull'
          ? t('ui.remoteTransferHost.pullSource')
          : t('ui.remoteTransferHost.fetchSource');
    return (
      <RemoteTransferSelectionForm
        state={state}
        tags={tags}
        title={title}
        onClose={close}
        choose={(selection, mode) => void coordinator.choose(selection, mode)}
        openWorkspace={openWorkspace}
        openConfiguration={openConfiguration}
      />
    );
  }

  if (state.phase === 'result' && state.batch && state.resultVisible) {
    return <PushTransferResults state={state} onClose={close} reviewRetry={() => void coordinator.retryPush()} openConfiguration={openConfiguration} />;
  }

  if (state.phase === 'review' && state.plan && !reviewingSecrets) {
    return (
      <PushTransferReviewDialog
        plan={state.plan}
        force={Boolean(state.intent?.force)}
        batch={state.batch}
        scan={state.scan}
        reviewingRetry={state.retrying}
        busy={state.busy}
        onClose={close}
        executePush={approve}
        retryScan={retryScan}
        openAllowlist={openAllowlist}
        openConfiguration={openConfiguration}
      />
    );
  }

  const title = reviewingSecrets
    ? t('ui.remoteTransferHost.secretScanPushPaused')
    : reviewingPull
      ? t('ui.remoteTransferHost.reviewPull')
      : t('ui.remoteTransferHost.transferResult');
  const modal = reviewingSecrets || (state.phase === 'result' && state.resultVisible);
  return (
    <>
      <DialogFrame
        open={modal}
        title={title}
        className={reviewingSecrets ? 'push-secret-dialog' : reviewingPull ? 'pull-recovery-dialog' : undefined}
        focusCancel={reviewingSecrets}
        closeOnBackdrop={false}
        onClose={reviewingSecrets ? openWorkspace : close}
        cancelLabel={reviewingSecrets ? t('ui.remoteTransferHost.cancelAndFix') : t('ui.common.close')}
      >
        <RemoteTransferPanel
          state={state}
          approve={approve}
          retryScan={retryScan}
          allowlistAndRescan={() => void coordinator.allowlistAndRescan()}
          openAllowlist={openAllowlist}
          retryPull={() => void coordinator.retryPull()}
          switchPullToDefault={() =>
            void coordinator.switchPullToDefault((path, remote, target) =>
              runGitCommand(
                target.localExists
                  ? gitWorkflowCommands.checkoutBranch(target.name)
                  : gitWorkflowCommands.createBranchFromRef(target.name, `refs/remotes/${remote}/${target.name}`),
                t('ui.remoteTransferHost.switchedToNamePullThereToUpdate', { name: target.name }),
                t('ui.remoteTransferHost.switchingBranch'),
                { expectedRepoPath: path },
              ),
            )
          }
          openWorkspace={openWorkspace}
          openConfiguration={openConfiguration}
        />
      </DialogFrame>
    </>
  );
}
