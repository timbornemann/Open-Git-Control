import { useOptionalSettingsContext, useOptionalUIContext } from '@/contexts/AppStateContext';
import { requestSettingsDestination, type SettingsDestination } from '@/app/state/settingsNavigationStore';

export function useOpenSettingsGroup() {
  const ui = useOptionalUIContext();
  const settings = useOptionalSettingsContext();
  return ui && settings
    ? (destination: SettingsDestination) => {
        ui.setActiveTab('settings', () => {
          requestSettingsDestination(destination);
          settings.onSelectSettingsTab(destination.tab);
        });
      }
    : undefined;
}
