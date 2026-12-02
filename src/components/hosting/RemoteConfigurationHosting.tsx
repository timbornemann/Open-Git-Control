import { useI18n } from '@/i18n';
import type { HostingConnection } from '@/types/hostingDtos';
import type { RemotePreferences } from '@/types/remoteTransfers';
type Props = { preferences: RemotePreferences; connections: HostingConnection[]; update: (next: RemotePreferences) => void; disabled: boolean };
export function RemoteConfigurationHosting({ preferences, connections, update, disabled }: Props) {
  const { t } = useI18n();
  const bindings = (preferences.bindings ?? []).filter((binding) => binding.repository);
  const current = bindings.findIndex(
    (binding) =>
      binding.remoteName === preferences.hostingRemote &&
      binding.repository?.connectionId === preferences.hostingRepository?.connectionId &&
      binding.repository?.repositoryId === preferences.hostingRepository?.repositoryId &&
      binding.repository?.fullPath === preferences.hostingRepository?.fullPath,
  );
  return (
    <section id="remote-hosting" className="remote-configuration__section">
      <h2>{t('ui.remoteConfigurationHosting.repositoryForPrsCiAndReleases')}</h2>
      <p>{t('ui.remoteConfigurationHosting.thisTargetDeterminesTheAccountAndRepository')}</p>
      <label>
        {t('ui.remoteConfigurationHosting.repositoryForHostingFeatures')}
        <select
          disabled={disabled}
          value={current < 0 ? '' : String(current)}
          onChange={(event) => {
            const binding = bindings[Number(event.target.value)];
            const next = { ...preferences };
            if (event.target.value === '' || !binding?.repository) {
              delete next.hostingRemote;
              delete next.hostingRepository;
            } else {
              next.hostingRemote = binding.remoteName;
              next.hostingRepository = binding.repository;
            }
            update(next);
          }}
        >
          <option value="">{t('ui.remoteConfigurationHosting.noHostingTarget')}</option>
          {bindings.map((binding, index) => (
            <option key={`${binding.remoteName}/${binding.url}`} value={index}>
              {binding.remoteName} ·{' '}
              {connections.find((connection) => connection.id === binding.repository?.connectionId)?.label ?? binding.repository?.connectionId} ·{' '}
              {binding.repository?.fullPath}
            </option>
          ))}
        </select>
      </label>
      {!bindings.length && <p>{t('ui.remoteConfigurationHosting.selectARemoteAboveAndBindAn')}</p>}
      <small>{t('ui.remoteConfigurationHosting.saveAppliesThisSelectionTheReleaseCreator')}</small>
    </section>
  );
}
