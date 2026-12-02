import { changeRequestLabel } from './hostingLabels';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { GitPullRequest, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { hostingClient } from '@/services/hostingClient';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import { checkoutHostedChange } from './checkoutHostedChange';
import { useGitStore } from '@/contexts/AppStateContext';
import { useI18n } from '@/i18n';
import type { HostedRepository, HostingCapabilities, HostingChangeRequest, HostingPage } from '@/types/hostingDtos';
import { hostedRepositoryKey, useHostingState } from './hostingState';
import { useHostingTask } from './useHostingTask';
import { HostingChangeRequestChecks } from './HostingChangeRequestChecks';
import { HostingCreateChangeRequest } from './HostingCreateChangeRequest';
import { HostingStateBadge } from './HostingStateBadge';

const mergeMethodLabels: Record<string, string> = {
  merge: 'ui.mergeMethods.merge',
  squash: 'ui.mergeMethods.squash',
  rebase: 'ui.mergeMethods.rebase',
  'fast-forward': 'ui.mergeMethods.fastForward',
};

export function HostingChangeRequests({
  repository,
  capabilities,
  repoPath,
}: {
  repository: HostedRepository;
  capabilities: HostingCapabilities;
  repoPath: string | null;
}) {
  const { t } = useI18n();
  const openExternalUrl = useOpenExternalUrl();
  const revision = useHostingState((s) => s.revision);
  const refresh = useGitStore((s) => s.triggerRefresh);
  const currentBranch = useGitStore((s) => s.currentBranch);
  const [filter, setFilter] = useState<'open' | 'closed' | 'all'>('open');
  const task = useHostingTask(`${hostedRepositoryKey(repository)}/${filter}`);
  const { run } = task;
  const [page, setPage] = useState<HostingPage<HostingChangeRequest>>({ items: [], nextCursor: null });
  const [method, setMethod] = useState(capabilities.mergeMethods[0] ?? 'merge');
  const [mergeMethods, setMergeMethods] = useState(capabilities.mergeMethods);
  const [message, setMessage] = useState('');
  const [mergeCandidate, setMergeCandidate] = useState<HostingChangeRequest | null>(null);
  const reload = useCallback(() => hostingClient.request('changeRequests', { repository: repository.ref, state: filter }), [repository, filter]);
  useEffect(() => {
    setPage({ items: [], nextCursor: null });
    if (capabilities.changeRequests) void run(reload, setPage);
  }, [capabilities.changeRequests, reload, revision, run]);
  const inspectMergeOptions = (change: HostingChangeRequest) =>
    void task.run(
      () => hostingClient.request('capabilities', { connectionId: change.target.connectionId, repository: change.target, targetBranch: change.targetBranch }),
      (allowed) => {
        setMergeMethods(allowed.mergeMethods);
        setMethod(allowed.mergeMethods[0] ?? '');
        setMergeCandidate(change);
      },
    );
  if (!capabilities.changeRequests) return <p>{t('ui.hostingChangeRequests.thisServerDoesNotSupportAChange')}</p>;
  return (
    <div className="hosting-changes">
      <div className="hosting-panel-toolbar">
        <SegmentedControl
          ariaLabel={t('ui.hostingChangeRequests.filterState')}
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'open', label: t('ui.hostingChangeRequests.open') },
            { value: 'closed', label: t('ui.hostingChangeRequests.closed') },
            { value: 'all', label: t('ui.hostingChangeRequests.all') },
          ]}
        />
        <Button icon={<RefreshCw size={14} />} disabled={task.busy} onClick={() => void task.run(reload, setPage)}>
          {t('ui.common.refresh')}
        </Button>
      </div>
      {page.items.map((change) => (
        <article className="hosting-card" key={change.id}>
          <div className="hosting-item-heading">
            <h3>
              #{change.number} {change.title}
            </h3>
            <HostingStateBadge state={change.state} />
          </div>
          <div className="hosting-item-meta">
            {change.author}
            {change.draft ? t('ui.hostingChangeRequests.draft') : ''}
          </div>
          <p>
            {change.source.fullPath}:{change.sourceBranch} → {change.target.fullPath}:{change.targetBranch}
          </p>
          <code>{change.headSha}</code>
          <HostingChangeRequestChecks key={change.headSha} change={change} />
          <div className="hosting-actions">
            <Button onClick={() => void openExternalUrl(change.htmlUrl)}>{t('ui.common.open')}</Button>
            <Button onClick={() => void navigator.clipboard.writeText(change.htmlUrl)}>{t('ui.hostingChangeRequests.copyLink')}</Button>
            {repoPath && (
              <Button
                disabled={task.busy}
                onClick={() =>
                  void task.run(
                    () => checkoutHostedChange({ repoPath, repository: repository.ref, id: change.id, expectedHeadSha: change.headSha }),
                    (done) => {
                      if (done) refresh();
                    },
                  )
                }
              >
                {t('ui.hostingChangeRequests.checkout')}
              </Button>
            )}
            {change.state === 'open' && !change.draft && (
              <Button disabled={task.busy} onClick={() => inspectMergeOptions(change)}>
                {t('ui.hostingChangeRequests.merge')}
              </Button>
            )}
          </div>
        </article>
      ))}
      {page.nextCursor && (
        <Button
          disabled={task.busy}
          onClick={() =>
            void task.run(
              () => hostingClient.request('changeRequests', { repository: repository.ref, state: filter, cursor: page.nextCursor! }),
              (next) => setPage({ ...next, items: [...page.items, ...next.items] }),
            )
          }
        >
          {t('ui.hostingChangeRequests.loadMore')}
        </Button>
      )}
      {!task.busy && !page.items.length && !task.error && (
        <div className="hosting-empty">
          <GitPullRequest size={30} aria-hidden="true" />
          <h3>{t('ui.hostingChangeRequests.noEntriesForThisFilter')}</h3>
        </div>
      )}
      {mergeCandidate && (
        <div className="hosting-card">
          <p>{t('ui.hostingChangeRequests.reviewedRevision', { number: mergeCandidate.number })}</p>
          <code>{mergeCandidate.headSha}</code>
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            {mergeMethods.map((value) => (
              <option key={value} value={value}>
                {mergeMethodLabels[value] ? t(mergeMethodLabels[value]) : value}
              </option>
            ))}
          </select>
          {!mergeMethods.length && <p>{t('ui.hostingChangeRequests.noMergeActionIsPermittedForThis')}</p>}
          <div className="hosting-actions">
            <Button
              variant="primary"
              disabled={task.busy || !mergeMethods.length}
              onClick={() =>
                void task.run(
                  async () => {
                    const result = await hostingClient.request('merge', {
                      repository: repository.ref,
                      id: mergeCandidate.id,
                      expectedHeadSha: mergeCandidate.headSha,
                      version: mergeCandidate.version,
                      method,
                    });
                    if (!result.merged) throw new Error(result.message);
                    return result;
                  },
                  (result) => {
                    setMessage(result.message);
                    setMergeCandidate(null);
                    void task.run(reload, setPage);
                    refresh();
                  },
                )
              }
            >
              {t('ui.hostingChangeRequests.confirmMerge')}
            </Button>
            <Button onClick={() => setMergeCandidate(null)}>{t('ui.common.cancel')}</Button>
          </div>
        </div>
      )}
      <details className="hosting-card">
        <summary>
          {t('ui.hostingChangeRequests.createRequest', {
            requestType: changeRequestLabel(capabilities.changeRequestLabel, t) ?? capabilities.changeRequestLabel,
          })}
        </summary>
        <HostingCreateChangeRequest
          repository={repository}
          initialDraft={{ title: '', body: '', sourceBranch: currentBranch || repository.defaultBranch, targetBranch: repository.defaultBranch }}
          onCreated={(created) => {
            setMessage(`#${created.number}: ${created.title}`);
            void task.run(reload, setPage);
          }}
        />
      </details>
      {message && (
        <p className="hosting-notice" role="status">
          {message}
        </p>
      )}
      {task.busy && (
        <p className="hosting-notice" role="status">
          {t('ui.common.loading')}
        </p>
      )}
      {task.error && (
        <p className="hosting-error" role="alert">
          {task.error}
        </p>
      )}
    </div>
  );
}
