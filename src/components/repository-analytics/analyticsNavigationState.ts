import type { CatalogTranslateFn } from '@/i18n';
import { create } from 'zustand';
import { normalizeRepoPathKey } from '@/utils/repoPath';

export type AnalyticsTab = 'overview' | 'hotspots' | 'contributions' | 'churn' | 'coupling' | 'comparison' | 'timeline';

export function analyticsSections(t: CatalogTranslateFn): { id: AnalyticsTab; label: string }[] {
  return [
    { id: 'overview', label: t('ui.analyticsNavigationState.overview') },
    { id: 'hotspots', label: t('ui.analyticsNavigationState.changeHotspots') },
    { id: 'contributions', label: t('ui.analyticsNavigationState.contributions') },
    { id: 'churn', label: t('ui.analyticsNavigationState.codeChurn') },
    { id: 'coupling', label: t('ui.analyticsNavigationState.fileCoupling') },
    { id: 'comparison', label: t('ui.analyticsNavigationState.releaseComparison') },
    { id: 'timeline', label: t('ui.analyticsNavigationState.timeline') },
  ];
}

// Sidebar selections and in-report drilldowns share a session-local, repository-bound route.
// A former line-attribution selection opens Contributions for the remainder of that session.
export const useAnalyticsNavigation = create<{ sections: Record<string, AnalyticsTab | 'ownership'> }>(() => ({ sections: {} }));

export function useAnalyticsTab(repoPath: string | null) {
  const key = repoPath ? normalizeRepoPathKey(repoPath) : '';
  return useAnalyticsNavigation((state) => {
    const tab = state.sections[key] ?? 'overview';
    return tab === 'ownership' ? 'contributions' : tab;
  });
}

export function selectAnalyticsTab(repoPath: string | null, tab: AnalyticsTab) {
  if (!repoPath) return;
  const key = normalizeRepoPathKey(repoPath);
  useAnalyticsNavigation.setState((state) => (state.sections[key] === tab ? state : { sections: { ...state.sections, [key]: tab } }));
}
