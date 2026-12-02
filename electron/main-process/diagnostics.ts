import { nativeText } from '../../src/shared/nativeTranslation';
import { nativeErrorMessage } from './nativeMessage';
import { app } from 'electron';
import type { GitService } from '../GitService';
import type { GitHubService } from '../GitHubService';
import type { AppSettings } from '../settings';
import { sanitizeRemoteUrl } from './parsing';
import type { UpdaterStatusPayload } from './updaterManager';
import { repositoryPathKey } from './activeRepositoryAuthorization';
import { getAutoCommitDiagnostics } from '../ai/AutoCommitDiagnostics';
import { systemToolsService } from '../system-tools/SystemToolsService';

type BuildDiagnosticsReportDependencies = {
  gitService: GitService;
  githubService: GitHubService;
  readSettingsWithMigration: () => AppSettings;
  getUpdaterStatus: () => UpdaterStatusPayload;
  getCommitStatsDiagnostics?: () => Array<{
    durationMs: number;
    cacheHit: boolean;
    aborted: boolean;
    timestamp: number;
  }>;
};

export function buildDiagnosticsReportFactory(deps: BuildDiagnosticsReportDependencies) {
  const { gitService, githubService, readSettingsWithMigration, getUpdaterStatus, getCommitStatsDiagnostics } = deps;

  return async function buildDiagnosticsReport(): Promise<{
    generatedAt: string;
    appVersion: string;
    platform: string;
    activeRepo: string | null;
    report: string;
  }> {
    const generatedAt = new Date().toISOString();
    const settings = readSettingsWithMigration();
    const activeRepo = gitService.getRepoPath();
    const updaterStatus = getUpdaterStatus();

    const lines: string[] = [];
    lines.push(nativeText(settings.language, 'diagnostics.title'));
    lines.push(nativeText(settings.language, 'diagnostics.generated', { time: generatedAt }));
    lines.push(nativeText(settings.language, 'diagnostics.version', { version: app.getVersion() }));
    lines.push(nativeText(settings.language, 'diagnostics.platform', { platform: process.platform, arch: process.arch }));
    lines.push(nativeText(settings.language, 'diagnostics.node', { version: process.version }));
    lines.push(nativeText(settings.language, 'diagnostics.electron', { version: process.versions.electron || '' }));
    lines.push(nativeText(settings.language, 'diagnostics.activeRepo', { repo: activeRepo || nativeText(settings.language, 'diagnostics.none') }));
    lines.push('');
    lines.push(nativeText(settings.language, 'diagnostics.tools'));
    const tools = systemToolsService.snapshot();
    lines.push(`checkedAt=${tools.checkedAt || 'pending'}`);
    for (const tool of tools.tools)
      lines.push(`${tool.id}: ${tool.state}; required=${tool.required}; version=${tool.version || ''}; executable=${tool.executable || ''}`);
    lines.push('');
    lines.push(nativeText(settings.language, 'diagnostics.settings'));
    lines.push(`language=${settings.language}`);
    lines.push(`theme=${settings.theme}`);
    lines.push(`autoFetchIntervalMs=${settings.autoFetchIntervalMs}`);
    lines.push(`confirmDangerousOps=${settings.confirmDangerousOps}`);
    lines.push(`showSecondaryHistory=${settings.showSecondaryHistory}`);
    lines.push(`secretScanBeforeCommitEnabled=${settings.secretScanBeforeCommitEnabled}`);
    lines.push(`secretScanBeforePushEnabled=${settings.secretScanBeforePushEnabled}`);
    lines.push(`secretScanStrictness=${settings.secretScanStrictness}`);
    lines.push('secretScanAllowlistScope=repository');
    lines.push(`aiProvider=${settings.aiProvider}`);
    lines.push(`githubHost=${settings.githubHost}`);
    lines.push(`oauthConfigured=${githubService.isDeviceFlowConfigured(settings.githubOauthClientId, settings.githubHost)}`);
    lines.push(`hasGeminiApiKey=${settings.hasGeminiApiKey}`);

    lines.push('');
    lines.push(nativeText(settings.language, 'diagnostics.updater'));
    lines.push(`state=${updaterStatus.state}`);
    lines.push(`availableVersion=${updaterStatus.availableVersion || ''}`);
    lines.push(`downloaded=${updaterStatus.downloaded}`);
    lines.push(`lastError=${updaterStatus.error || ''}`);

    const activeRepoKey = activeRepo ? repositoryPathKey(activeRepo) : null;
    const gitDiagnostics = activeRepoKey
      ? gitService
          .getSchedulerDiagnostics()
          .filter((entry) => repositoryPathKey(entry.repoPath) === activeRepoKey)
          .slice(-20)
      : [];
    lines.push('');
    lines.push(nativeText(settings.language, 'diagnostics.scheduler'));
    lines.push(`entries=${gitDiagnostics.length}`);
    for (const entry of gitDiagnostics) {
      lines.push(
        `${new Date(entry.timestamp).toISOString()} repoPath=${JSON.stringify(entry.repoPath)} kind=${entry.kind} command=${entry.command} durationMs=${entry.durationMs} queueWaitMs=${entry.queueWaitMs ?? 0} resultBytes=${entry.resultBytes} aborted=${entry.aborted}`,
      );
    }

    lines.push('', nativeText(settings.language, 'diagnostics.staging'));
    for (const entry of (gitService.staging?.getDiagnostics() || [])
      .filter((entry) => activeRepoKey && repositoryPathKey(entry.repoPath) === activeRepoKey)
      .slice(-20))
      lines.push(JSON.stringify(entry));
    lines.push('', nativeText(settings.language, 'diagnostics.workingTree'));
    for (const entry of (gitService.getWorkingTreeReadDiagnostics?.() || [])
      .filter((entry) => activeRepoKey && repositoryPathKey(entry.repoPath) === activeRepoKey)
      .slice(-20))
      lines.push(JSON.stringify(entry));

    const statsDiagnostics = getCommitStatsDiagnostics?.().slice(-20) || [];
    lines.push('');
    lines.push(nativeText(settings.language, 'diagnostics.statsCache'));
    lines.push(`entries=${statsDiagnostics.length}`);
    lines.push(`cacheHits=${statsDiagnostics.filter((entry) => entry.cacheHit).length}`);
    lines.push(`aborted=${statsDiagnostics.filter((entry) => entry.aborted).length}`);
    lines.push('');
    lines.push(nativeText(settings.language, 'diagnostics.autoCommit'));
    for (const entry of getAutoCommitDiagnostics(activeRepo)) lines.push(JSON.stringify(entry));

    if (activeRepo) {
      lines.push('');
      lines.push('[Git]');
      try {
        const status = await gitService.runCommandAtPath(activeRepo, ['status', '-sb']);
        lines.push('status -sb:');
        lines.push(status || nativeText(settings.language, 'diagnostics.empty'));
      } catch (error: unknown) {
        lines.push(nativeText(settings.language, 'diagnostics.commandFailed', { command: 'status -sb', error: nativeErrorMessage(error, settings.language) }));
      }

      try {
        const remotes = await gitService.runCommandAtPath(activeRepo, ['remote', '-v']);
        lines.push('');
        lines.push('remote -v:');
        lines.push(
          remotes
            .split('\n')
            .map((line) => sanitizeRemoteUrl(line))
            .join('\n') || nativeText(settings.language, 'diagnostics.empty'),
        );
      } catch (error: unknown) {
        lines.push(nativeText(settings.language, 'diagnostics.commandFailed', { command: 'remote -v', error: nativeErrorMessage(error, settings.language) }));
      }
    }

    return {
      generatedAt,
      appVersion: app.getVersion(),
      platform: `${process.platform}-${process.arch}`,
      activeRepo,
      report: lines.join('\n'),
    };
  };
}
