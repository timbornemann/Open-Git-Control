import type { CatalogTranslateFn } from '@/i18n';
import type { SettingsTabId } from '@/app/state/contracts';

export const getSettingsCategories = (t: CatalogTranslateFn) => [
  { id: 'general' as const, label: t('ui.settingsNavigation.general'), description: t('ui.settingsNavigation.appearanceAndGitWorkflow') },
  {
    id: 'shortcuts' as const,
    label: t('ui.settingsNavigation.keyboardShortcuts'),
    description: t('ui.settingsNavigation.viewAndChangeKeyBindings'),
  },
  {
    id: 'integrations' as const,
    label: t('ui.settingsNavigation.accountsServers'),
    description: t('ui.settingsNavigation.hostingConnectionsAndSignIn'),
  },
  { id: 'api' as const, label: t('ui.settingsNavigation.aiApi'), description: t('ui.settingsNavigation.modelsAndLocalInterfaces') },
  { id: 'security' as const, label: t('ui.settingsNavigation.security'), description: t('ui.settingsNavigation.confirmationsAndSecretScans') },
  {
    id: 'backups' as const,
    label: t('ui.settingsNavigation.repositoryBackups'),
    description: t('ui.settingsNavigation.backUpLocalCommitsAndManageSaved'),
  },
  {
    id: 'system' as const,
    label: t('ui.settingsNavigation.appDiagnostics'),
    description: t('ui.settingsNavigation.updatesFeedbackAndOperations'),
  },
  {
    id: 'help' as const,
    label: t('ui.settingsNavigation.introductionHelp'),
    description: t('ui.settingsNavigation.interactiveExercisesAndAnswersToCommonQuestions'),
  },
];

export const getSettingsGroups = (t: CatalogTranslateFn) =>
  [
    {
      id: 'tutorial',
      tab: 'help',
      title: t('ui.settingsNavigation.interactiveIntroduction'),
      description: t('ui.settingsNavigation.practiceWithSampleDataAndFindHelp'),
      keywords: t('ui.settingsKeywords.tutorial'),
    },
    {
      id: 'keyboard-shortcuts',
      tab: 'shortcuts',
      title: t('ui.settingsNavigation.keyboardShortcuts'),
      description: t('ui.settingsNavigation.runAppActionsFromTheKeyboardAnd'),
      keywords: t('ui.settingsKeywords.keyboard-shortcuts'),
    },
    {
      id: 'appearance',
      tab: 'general',
      title: t('ui.settingsNavigation.appearance'),
      description: t('ui.settingsNavigation.themeLanguageAndWindowLayout'),
      keywords: t('ui.settingsKeywords.appearance'),
    },
    {
      id: 'workflow',
      tab: 'general',
      title: t('ui.settingsNavigation.gitCommits'),
      description: t('ui.settingsNavigation.defaultsForBranchesHistoryAndCommitMessages'),
      keywords: t('ui.settingsKeywords.workflow'),
    },
    {
      id: 'git-identity',
      tab: 'general',
      title: t('ui.settingsNavigation.gitCommitIdentity'),
      description: t('ui.settingsNavigation.nameAndEmailForThisRepositoryOr'),
      keywords: t('ui.settingsKeywords.git-identity'),
    },
    {
      id: 'synchronization',
      tab: 'general',
      title: t('ui.settingsNavigation.synchronization'),
      description: t('ui.settingsNavigation.fetchRemoteChangesInTheBackground'),
      keywords: t('ui.settingsKeywords.synchronization'),
    },
    {
      id: 'accounts',
      tab: 'integrations',
      title: t('ui.settingsNavigation.hostingConnections'),
      description: t('ui.settingsNavigation.manageAccountsForGitHubForgejoGitLabAnd'),
      keywords: t('ui.settingsKeywords.accounts'),
    },
    {
      id: 'ai-provider',
      tab: 'api',
      title: t('ui.settingsNavigation.aiConnection'),
      description: t('ui.settingsNavigation.connectAProviderChooseAModelAnd'),
      keywords: t('ui.settingsKeywords.ai-provider'),
    },
    {
      id: 'ai-output',
      tab: 'api',
      title: t('ui.settingsNavigation.aiOutput'),
      description: t('ui.settingsNavigation.styleAndLanguageOfGeneratedCommitMessages'),
      keywords: t('ui.settingsKeywords.ai-output'),
    },
    {
      id: 'ai-automation',
      tab: 'api',
      title: t('ui.settingsNavigation.aiAutoCommit'),
      description: t('ui.settingsNavigation.enableAutomaticSplittingAndCommittingOfChanges'),
      keywords: t('ui.settingsKeywords.ai-automation'),
    },
    {
      id: 'local-api',
      tab: 'api',
      title: t('ui.settingsNavigation.localApi'),
      description: t('ui.settingsNavigation.localPlanningServiceConnectionAndAccessTokens'),
      keywords: t('ui.settingsKeywords.local-api'),
    },
    {
      id: 'api-agent',
      tab: 'api',
      title: t('ui.settingsNavigation.connectAgents'),
      description: t('ui.settingsNavigation.mcpConfigurationAndExamplesForExternalTools'),
      keywords: t('ui.settingsKeywords.api-agent'),
    },
    {
      id: 'api-reference',
      tab: 'api',
      title: t('ui.settingsNavigation.apiReference'),
      description: t('ui.settingsNavigation.lookUpAvailablePlanningAndMcpEndpoints'),
      keywords: t('ui.settingsKeywords.api-reference'),
    },
    {
      id: 'safeguards',
      tab: 'security',
      title: t('ui.settingsNavigation.gitSafeguards'),
      description: t('ui.settingsNavigation.confirmationsForDangerousGitOperations'),
      keywords: t('ui.settingsKeywords.safeguards'),
    },
    {
      id: 'secret-scan',
      tab: 'security',
      title: t('ui.settingsNavigation.secretScan'),
      description: t('ui.settingsNavigation.checkCommitsAndPushesBeforePublishing'),
      keywords: t('ui.settingsKeywords.secret-scan'),
    },
    {
      id: 'allowlist',
      tab: 'security',
      title: t('ui.settingsNavigation.repositoryAllowlist'),
      description: t('ui.settingsNavigation.exceptionsAreManagedAndSharedInEach'),
      keywords: t('ui.settingsKeywords.allowlist'),
    },
    {
      id: 'updates',
      tab: 'system',
      title: t('ui.settingsNavigation.appUpdates'),
      description: t('ui.settingsNavigation.installedVersionAndUpdates'),
      keywords: t('ui.settingsKeywords.updates'),
    },
    {
      id: 'user-notes',
      tab: 'system',
      title: t('ui.settingsNavigation.userNotices'),
      description: t('ui.settingsNavigation.readDeveloperMessagesAndSavedInformation'),
      keywords: t('ui.settingsKeywords.user-notes'),
    },
    {
      id: 'tools',
      tab: 'system',
      title: t('ui.settingsNavigation.systemTools'),
      description: t('ui.settingsNavigation.checkAndInstallGitAndOptionallyGit'),
      keywords: t('ui.settingsKeywords.tools'),
    },
    {
      id: 'feedback',
      tab: 'system',
      title: t('ui.settingsNavigation.feedbackIssueReports'),
      description: t('ui.settingsNavigation.reportBugsIdeasAndQuestionsAboutThe'),
      keywords: t('ui.settingsKeywords.feedback'),
    },
    {
      id: 'diagnostics',
      tab: 'system',
      title: t('ui.settingsNavigation.diagnostics'),
      description: t('ui.settingsNavigation.copyARedactedDiagnosticReportForTroubleshooting'),
      keywords: t('ui.settingsKeywords.diagnostics'),
    },
    {
      id: 'branch-backups',
      tab: 'backups',
      title: t('ui.settingsNavigation.manageBackups'),
      description: t('ui.settingsNavigation.destinationAutomaticSelectionAndStorageUsage'),
      keywords: t('ui.settingsKeywords.branch-backups'),
    },
    {
      id: 'storage',
      tab: 'system',
      title: t('ui.settingsNavigation.storageCleanup'),
      description: t('ui.settingsNavigation.storageUsageAutomaticMaintenanceAndRecoveryBackups'),
      keywords: t('ui.settingsKeywords.storage'),
    },
    {
      id: 'jobs',
      tab: 'system',
      title: t('ui.settingsNavigation.operationHistory'),
      description: t('ui.settingsNavigation.recentGitOperationsAndTheirResults'),
      keywords: t('ui.settingsKeywords.jobs'),
    },
  ] as const satisfies ReadonlyArray<{ id: string; tab: SettingsTabId; title: string; description: string; keywords: string }>;

export type SettingsGroupId = ReturnType<typeof getSettingsGroups>[number]['id'];

const normalize = (value: string) =>
  value
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-–—/&]+/g, ' ');

export const searchSettingsGroups = (query: string, t: CatalogTranslateFn) => {
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  const categories = getSettingsCategories(t);
  return getSettingsGroups(t).filter((group) => {
    const category = categories.find((item) => item.id === group.tab)!;
    const text = normalize(`${group.title} ${group.description} ${group.keywords} ${category.label}`);
    return terms.every((term) => text.includes(term));
  });
};
