import type { CatalogTranslateFn } from '@/i18n';
import { openSystemTools } from '@/app/state/systemToolsStore';
import { ensureCommitIdentity } from '@/app/state/gitIdentityStore';
import { useHostingState } from '@/components/hosting/hostingState';
import { hideRemoteTransferResult } from '@/components/hosting/remoteTransferState';
import { gitClient } from '@/services/gitClient';
import { GitIpcError } from '@/services/gitIpcError';
import { hostingClient, transferClient } from '@/services/hostingClient';
import type { GitErrorContext, NotificationMessage } from '@/types/notifications';
import { describeGitFailure, explainGitNotification } from '@/utils/gitFailure';
import { parseFirstConflictPathFromPorcelain } from '@/utils/gitParsing/conflicts';
import { normalizeRepoPathKey } from '@/utils/repoPath';

export type GitErrorEnvironment = {
  repoPath: string | null;
  t: CatalogTranslateFn;
  notify: (message: NotificationMessage) => unknown;
  openWorkspace: () => void;
  openRepositories: () => void;
  openAccounts: (connectionId?: string) => void;
  openRemoteConfiguration: () => void;
  openConflict: (path: string) => void;
};
type EnvironmentReader = () => GitErrorEnvironment | null;
const notificationContext = (message: NotificationMessage, repoPath: string | null): GitErrorContext | undefined =>
  message.gitContext ?? (repoPath ? { repoPath } : undefined);

function usesSystemCredentials(context?: GitErrorContext): boolean {
  return context?.connectionId === null || Boolean(context?.url && !/^https?:\/\//i.test(context.url));
}

function notificationFailureKind(message: NotificationMessage, t: CatalogTranslateFn) {
  if (message.gitError) return message.gitError.kind;
  if (message.gitErrorSummary) return null;
  return describeGitFailure(message.technicalDetails || message.msg, t, Boolean(message.gitContext))?.kind;
}

/** Every remedy retains the repository/account of the failed operation. */
export function prepareGitErrorNotification(message: NotificationMessage, read: EnvironmentReader): NotificationMessage {
  const environment = read();
  if (!environment || message.errorExplained) return message;
  const prepared = explainGitNotification(message, environment.t);
  if (!prepared.errorExplained) return message;
  const kind = notificationFailureKind(message, environment.t);
  if (!kind || kind === 'cancelled') return prepared;
  const context = notificationContext(message, environment.repoPath);
  const connectionId = context?.connectionId;
  const account = () => {
    const connections = useHostingState.getState().connections;
    return JSON.stringify(connectionId ? connections.find((connection) => connection.id === connectionId) : connections);
  };
  const accountSnapshot = account();
  const session = hostingClient.sessionVersion(connectionId ?? undefined);
  const current = () => {
    const next = read();
    return Boolean(
      next &&
      (!context || (next.repoPath && normalizeRepoPathKey(next.repoPath) === normalizeRepoPathKey(context.repoPath))) &&
      account() === accountSnapshot &&
      hostingClient.sessionVersion(connectionId ?? undefined) === session,
    );
  };
  const run =
    (work: () => void | Promise<unknown>, needsContext = true, verifyEndpoint = false) =>
    () => {
      if (needsContext && !current()) {
        read()?.notify({
          msg: environment.t('ui.gitErrorPresentation.theRepositoryOrAccountChangedStartThe'),
          isError: false,
          kind: 'info',
        });
        return;
      }
      void Promise.resolve()
        .then(async () => {
          if (needsContext && !current()) return;
          if (verifyEndpoint && context?.remote && context.url) {
            const [snapshot, preferences] = await Promise.all([
              transferClient.request('getRemotes', { repoPath: context.repoPath }),
              transferClient.request('getPreferences', { repoPath: context.repoPath }),
            ]);
            if (!current()) return;
            const remote = snapshot.remotes.find((item) => item.name === context.remote);
            const binding = preferences.bindings?.find((item) => item.remoteName === context.remote && item.url === context.url);
            const boundAccount = binding?.credentialMode === 'system' ? null : (binding?.repository?.connectionId ?? null);
            if (
              !remote ||
              ![...remote.fetchUrls, ...remote.pushUrls].includes(context.url) ||
              (context.connectionId !== undefined && context.connectionId !== boundAccount)
            )
              throw new Error(t('ui.failures.bindingChanged'));
          }
          if (!needsContext || current()) return work();
        })
        .catch((error: unknown) => {
          if (current())
            read()?.notify({
              msg: error instanceof Error ? error.message : String(error),
              isError: true,
              gitError: error instanceof GitIpcError ? error.gitError : undefined,
              gitContext: context,
            });
        });
    };
  let action: NonNullable<NotificationMessage['actions']>[number] | undefined;
  const { t } = environment;
  switch (kind) {
    case 'git-missing':
    case 'lfs-missing':
      action = {
        label: kind === 'git-missing' ? t('ui.gitErrorPresentation.installGit') : t('ui.gitErrorPresentation.installGitLfs'),
        onClick: run(() => {
          hideRemoteTransferResult();
          openSystemTools(kind === 'git-missing' ? 'git' : 'git-lfs');
        }, false),
      };
      break;
    case 'workflow-permission':
    case 'authentication':
      action = usesSystemCredentials(context)
        ? { label: t('ui.gitErrorPresentation.checkCredentials'), onClick: run(environment.openRemoteConfiguration, true, true) }
        : { label: t('ui.gitErrorPresentation.signIn'), onClick: run(() => environment.openAccounts(connectionId ?? undefined), true, true) };
      break;
    case 'connection':
      action =
        context?.remote && context.url
          ? {
              label: t('ui.gitErrorPresentation.verifyConnectionAgain'),
              onClick: run(async () => {
                environment.notify({ msg: t('ui.gitErrorPresentation.verifyingConnection'), isError: false, kind: 'info' });
                await transferClient.request('checkConnection', {
                  repoPath: context.repoPath,
                  remote: context.remote!,
                  url: context.url!,
                  connectionId: context.connectionId,
                });
                if (current())
                  read()?.notify({
                    msg: t('ui.gitErrorPresentation.theGitEndpointIsReachableYouCan'),
                    isError: false,
                    kind: 'success',
                  });
              }),
            }
          : { label: t('ui.gitErrorPresentation.openRemoteConfiguration'), onClick: run(environment.openRemoteConfiguration) };
      break;
    case 'conflict':
      if (context)
        action = {
          label: t('ui.gitErrorPresentation.openConflict'),
          onClick: run(async () => {
            const status = await gitClient.runGitCommandForRepo(context.repoPath, 'statusPorcelain');
            if (!current()) return;
            if (!status.success) throw new GitIpcError(status);
            const path = parseFirstConflictPathFromPorcelain(String(status.data ?? ''));
            if (path) environment.openConflict(path);
            else
              read()?.notify({
                msg: t('ui.gitErrorPresentation.thereAreNoUnresolvedFileConflictsLeft'),
                isError: false,
                kind: 'info',
              });
          }),
        };
      break;
    case 'identity':
      if (context) action = { label: t('ui.gitErrorPresentation.setUpCommitIdentity'), onClick: run(() => ensureCommitIdentity(context.repoPath)) };
      break;
    case 'configuration':
      action = { label: t('ui.gitErrorPresentation.openRemoteConfiguration'), onClick: run(environment.openRemoteConfiguration) };
      break;
    case 'repository':
      action = { label: t('ui.gitErrorPresentation.openRepositoryList'), onClick: run(environment.openRepositories, false) };
      break;
    case 'local-changes':
    case 'remote-branch-missing':
    case 'diverged':
    case 'locked':
    case 'unknown':
      if (context) action = { label: t('ui.gitErrorPresentation.openWorkspace'), onClick: run(environment.openWorkspace) };
      break;
  }
  return { ...prepared, gitContext: context, actions: [...(action ? [action] : []), ...(message.actions ?? [])] };
}
