import type { CatalogTranslateFn } from '@/i18n';
import { useI18n } from '@/i18n';
import type { GitPullConfigurationDto, PullStrategy, RemotePreferences } from '@/types/remoteTransfers';

function configuredBehavior(configuration: GitPullConfigurationDto, t: CatalogTranslateFn): string {
  const { rebase, fastForward } = configuration;
  if (fastForward?.value === 'only') return t('ui.remotePullStrategy.fastForwardOnly');
  if (rebase?.value === 'merges') return t('ui.remotePullStrategy.rebasePreservingMergeCommits');
  if (rebase?.value === 'interactive') return t('ui.remotePullStrategy.interactiveRebase');
  if (rebase?.value === 'true') return t('ui.pullRequestPanel.rebase');
  if (rebase || fastForward?.key === 'pull.ff') {
    return fastForward?.value === 'false' ? t('ui.remotePullStrategy.mergeWithAMergeCommit') : t('ui.remotePullStrategy.mergeFastForwardAllowed');
  }
  return t('ui.remotePullStrategy.noExplicitPullStrategyConfiguredYourGit');
}

export function RemotePullStrategy({
  preferences,
  configuration,
  update,
  disabled,
}: {
  preferences: RemotePreferences;
  configuration: GitPullConfigurationDto | null;
  update: (next: RemotePreferences) => void;
  disabled: boolean;
}) {
  const { t } = useI18n();
  return (
    <>
      <label>
        {t('ui.remotePullStrategy.pullStrategy')}
        <select
          aria-label={t('ui.remotePullStrategy.pullStrategy')}
          disabled={disabled}
          value={preferences.pullStrategy ?? 'default'}
          onChange={(event) => update({ ...preferences, pullStrategy: event.target.value as PullStrategy })}
        >
          <option value="default">{t('ui.remotePullStrategy.useGitDefault')}</option>
          <option value="rebase">{t('ui.remotePullStrategy.rebaseReplayLocalCommits')}</option>
          <option value="merge">{t('ui.remotePullStrategy.mergeCombineHistories')}</option>
          <option value="ff-only">{t('ui.remotePullStrategy.fastForwardOnlyWithoutNewMergeCommits')}</option>
        </select>
      </label>
      {(preferences.pullStrategy ?? 'default') === 'default' && configuration && (
        <div className="remote-configuration__pull-behavior">
          <small>{t('ui.remotePullStrategy.effectiveConfiguration', { behavior: configuredBehavior(configuration, t) })}</small>
          {(configuration.rebase || configuration.fastForward || configuration.mergeOptions) && (
            <details className="remote-configuration__git-details">
              <summary>{t('ui.remotePullStrategy.showGitConfigurationValues')}</summary>
              {[configuration.rebase, configuration.fastForward]
                .filter((entry) => entry !== null)
                .map((entry) => (
                  <code key={entry.key}>
                    {entry.key} = {entry.value}
                  </code>
                ))}
              {configuration.mergeOptions && (
                <code>
                  branch.{configuration.branch}.mergeOptions = {configuration.mergeOptions}
                </code>
              )}
            </details>
          )}
        </div>
      )}
      {(preferences.pullStrategy ?? 'default') === 'default' && !configuration && (
        <small>{t('ui.remotePullStrategy.theEffectiveGitConfigurationIsCurrentlyUnavailable')}</small>
      )}
      {preferences.pullStrategy === 'rebase' && <small>{t('ui.remotePullStrategy.replayLocalCommitsOnTopOfThe')}</small>}
      {preferences.pullStrategy === 'merge' && <small>{t('ui.remotePullStrategy.combineHistoriesAndCreateAMergeCommit')}</small>}
      {preferences.pullStrategy === 'ff-only' && <small>{t('ui.remotePullStrategy.onlyMoveTheBranchForwardStopThe')}</small>}
      <small>{t('ui.remotePullStrategy.appliesToNormalPullsInThisRepository')}</small>
    </>
  );
}
