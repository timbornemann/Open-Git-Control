import type { AppSettingsDto } from '@/types/appDtos';

export const THEME_OPTIONS: Array<{
  value: AppSettingsDto['theme'];
  label: string;
}> = [
  { value: 'copper-night', label: 'ui.themes.copperNight' },
  { value: 'midnight-teal', label: 'ui.themes.midnightTeal' },
  { value: 'graphite-blue', label: 'ui.themes.graphiteBlue' },
  { value: 'forest-copper', label: 'ui.themes.forestCopper' },
  { value: 'porcelain-light', label: 'ui.themes.porcelainLight' },
  { value: 'ember-slate', label: 'ui.themes.emberSlate' },
  { value: 'arctic-mint', label: 'ui.themes.arcticMint' },
  { value: 'mono-dark-red', label: 'ui.themes.monoDarkRed' },
  { value: 'mono-light-red', label: 'ui.themes.monoLightRed' },
  { value: 'mono-dark-green', label: 'ui.themes.monoDarkGreen' },
  { value: 'mono-light-green', label: 'ui.themes.monoLightGreen' },
];
