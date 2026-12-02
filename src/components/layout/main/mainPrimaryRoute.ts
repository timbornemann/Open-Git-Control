import type { AppTabId } from '@/app/state/contracts';
import type { TranslationVariables } from '@/i18n';
import type { DiffRequest } from '@/types/diff';

export type MainPrimaryRoute =
  | 'localRepos'
  | 'planner'
  | 'settings'
  | 'runConfig'
  | 'secretScanAllowlist'
  | 'remoteConfig'
  | 'analytics'
  | 'releaseCreator'
  | 'repositoryPublication'
  | 'runConsole'
  | 'hosting'
  | 'recovery'
  | 'conflict'
  | 'diff'
  | 'file'
  | 'graph';

type RouteParams = {
  activeConflictPath: string | null;
  activeDiffRequest: DiffRequest | null;
  workingDirectoryFilePath?: string | null;
  activeTab: AppTabId;
  showRecoveryCenter: boolean;
  showRunConsole: boolean;
  showRunConfig?: boolean;
  showSecretScanAllowlist?: boolean;
  showRemoteConfig?: boolean;
  showReleaseCreator?: boolean;
  showRepositoryPublication?: boolean;
};

type Translate = (key: string, variables?: TranslationVariables) => string;

export const getMainPrimaryRoute = ({
  activeConflictPath,
  activeDiffRequest,
  workingDirectoryFilePath,
  activeTab,
  showRecoveryCenter,
  showRunConsole,
  showRunConfig,
  showSecretScanAllowlist,
  showRemoteConfig,
  showReleaseCreator,
  showRepositoryPublication,
}: RouteParams): MainPrimaryRoute => {
  if (activeTab === 'localRepos') return 'localRepos';
  if (activeTab === 'planner') return 'planner';
  if (activeTab === 'settings') return 'settings';
  if (activeTab === 'analytics') return 'analytics';
  if (activeTab === 'repo' && showSecretScanAllowlist) return 'secretScanAllowlist';
  if (activeTab === 'repo' && showRepositoryPublication) return 'repositoryPublication';
  if (activeTab === 'repo' && showReleaseCreator) return 'releaseCreator';
  if (activeTab === 'repo' && showRemoteConfig) return 'remoteConfig';
  if (activeTab === 'repo' && showRunConfig) return 'runConfig';
  if (activeTab === 'repo' && showRunConsole) return 'runConsole';
  if (activeTab === 'hosting' || activeTab === 'github') return 'hosting';
  if (showRecoveryCenter) return 'recovery';
  if (activeConflictPath) return 'conflict';
  if (activeDiffRequest) return 'diff';
  if (workingDirectoryFilePath) return 'file';
  return 'graph';
};

export const getMainPrimaryTitle = (route: MainPrimaryRoute, t: Translate): string => {
  switch (route) {
    case 'analytics':
      return t('ui.mainPrimaryRoute.statisticsAnalytics');
    case 'settings':
      return t('generated.components.layout.main.mainprimarypane.settings_c6256784');
    case 'runConfig':
      return t('ui.mainPrimaryRoute.runConfiguration');
    case 'secretScanAllowlist':
      return t('ui.mainPrimaryRoute.secretScanAllowlist');
    case 'remoteConfig':
      return t('ui.mainPrimaryRoute.remoteConfiguration');
    case 'releaseCreator':
      return t('ui.mainPrimaryRoute.createRelease');
    case 'repositoryPublication':
      return t('ui.mainPrimaryRoute.publishRepository');
    case 'recovery':
      return t('generated.components.layout.main.mainprimarypane.recovery_center_0adebec8');
    case 'conflict':
      return t('generated.components.layout.main.mainprimarypane.conflict_resolver_1f790ac5');
    case 'diff':
    case 'file':
      return t('ui.mainPrimaryRoute.fileViewer');
    default:
      return '';
  }
};

export const hasMainPrimaryHeader = (route: MainPrimaryRoute): boolean =>
  route !== 'localRepos' && route !== 'planner' && route !== 'analytics' && route !== 'hosting' && route !== 'graph' && route !== 'runConsole';
