import { nativeErrorMessage } from './main-process/nativeMessage';
import { handleNativeRequest } from './main-process/handleNativeRequest';
import { NativeMessageError } from '../src/shared/nativeTranslation';
import { app, BrowserWindow } from 'electron';
import * as path from 'path';
import { aiService } from './AiService';
import { CommitStatsService } from './CommitStatsService';
import { gitService } from './GitService';
import { githubService } from './GitHubService';
import { SecretScanService } from './SecretScanService';
import { buildDiagnosticsReportFactory } from './main-process/diagnostics';
import { setupIPC } from './main-process/ipc/setupIPC';
import { getGeminiApiKeyFromSecureStore, getOpenAiApiKeyFromSecureStore, readSettingsWithMigration } from './main-process/settingsStore';
import { UpdaterManager } from './main-process/updaterManager';
import { UserNotesManager } from './main-process/UserNotesManager';
import { prepareRecoveryUpdater, registerRecoveryShortcuts } from './main-process/recoveryUpdater';
import { createMainWindow } from './main-process/windowFactory';
import { flushMainWindowState } from './main-process/windowState';
import type { PlanningApiServerHandle } from './main-process/planningApiServer';
import { startPlanningApiServer } from './main-process/planningApiServer';
import { enforceProductionCommandLineSecurity, installAppSecurity, isDevelopmentRuntime } from './main-process/security';
import { acquireSingleInstanceLock } from './main-process/singleInstance';
import { installIpcSenderValidation } from './main-process/ipcSecurity';
import { installHtmlPreviewProtocol, registerHtmlPreviewScheme } from './main-process/htmlPreviewProtocol';
import { systemToolsService } from './system-tools/SystemToolsService';
import { registerSystemToolsHandlers } from './system-tools/registerSystemToolsHandlers';
import { IpcChannel } from '../src/types/ipcContract';
import type { PlanningApiTokenLifetime } from './main-process/planningApiAuth';
import { clearSavedPlanningApiAuthToken, generateSavedPlanningApiAuthToken, getPlanningApiAuthState } from './main-process/planningApiAuth';
import { configureBrowserCacheSwitches, configureCodeCache } from './main-process/browserCacheMaintenance';
import { isHttpCacheWorker } from './main-process/httpCacheWorker';
import { finishBeforeQuit } from './main-process/finishBeforeQuit';
import { initializeStartupDiagnostics, recordStartup, flushStartupDiagnostics } from './main-process/startupDiagnostics';
import { TutorialProgressStore } from './main-process/tutorialProgress';
import { registerTutorialHandlers } from './main-process/tutorialHost';

// A packaged app in "dev mode" would load the localhost dev server, open
// DevTools and apply the relaxed dev CSP; isDevelopmentRuntime() gates on
// app.isPackaged, the authoritative signal for a built application.
const isDev = isDevelopmentRuntime();
const APP_DISPLAY_NAME = 'Open-Git-Control';
const WINDOWS_APP_ID = 'com.opengitcontrol.app';

const openMainWindowIfReady = () => {
  if (app.isReady() && BrowserWindow.getAllWindows().length === 0) {
    createMainWindow(isDev, APP_DISPLAY_NAME, __dirname, () => gitService.runner.deferBackgroundReads());
  }
};

const isPrimaryInstance = !isHttpCacheWorker && acquireSingleInstanceLock(app, BrowserWindow, openMainWindowIfReady);

if (isPrimaryInstance) {
  // Classify the profile before diagnostics, caches or services create files.
  const tutorialProgress = new TutorialProgressStore(app.getPath('userData'));
  const stopStartupDiagnostics = initializeStartupDiagnostics();
  configureBrowserCacheSwitches(isDev);
  registerHtmlPreviewScheme();
  installIpcSenderValidation({ isDev, mainProcessDir: __dirname });
  registerTutorialHandlers(tutorialProgress, isDev, __dirname);
  const updaterManager = new UpdaterManager(isDev);
  let userNotesManager: UserNotesManager | null = null;
  let planningApiServer: PlanningApiServerHandle | null = null;
  let planningApiError: string | null = null;
  let repositoryRunService: { dispose: () => void } | null = null;
  let stopSystemTools: (() => void) | undefined;
  let disposeStorageMaintenance: (() => Promise<void>) | undefined;
  let disposeSecretScans: (() => void) | undefined;
  const preferredPlanningApiPort = (() => {
    const parsed = Number(process.env.OPEN_GIT_CONTROL_API_PORT || '2990');
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 2990;
  })();
  const secretScanService = new SecretScanService(gitService);
  const commitStatsService = new CommitStatsService(gitService, () => path.join(app.getPath('userData'), 'commit-stats-v1.jsonl'));

  const buildDiagnosticsReport = buildDiagnosticsReportFactory({
    gitService,
    githubService,
    readSettingsWithMigration,
    getUpdaterStatus: () => updaterManager.getStatus(),
    getCommitStatsDiagnostics: () => commitStatsService.getDiagnostics(),
  });

  const isPlanningApiTokenLifetime = (value: unknown): value is PlanningApiTokenLifetime =>
    value === 'day' || value === 'month' || value === 'year' || value === 'forever';

  const buildPlanningApiInfo = () => {
    const disabled = process.env.OPEN_GIT_CONTROL_API_DISABLED === 'true';
    const serverUrl = planningApiServer?.url || null;
    const parsedUrl = serverUrl ? new URL(serverUrl) : null;
    const normalizedBaseUrl = serverUrl ? `${serverUrl}/api/` : null;
    const authState = getPlanningApiAuthState();

    return {
      enabled: !disabled,
      status: disabled ? 'disabled' : planningApiServer ? 'running' : planningApiError ? 'error' : 'starting',
      host: parsedUrl?.hostname || '127.0.0.1',
      port: parsedUrl ? Number(parsedUrl.port) : null,
      preferredPort: preferredPlanningApiPort,
      baseUrl: serverUrl,
      apiUrl: normalizedBaseUrl,
      mcpUrl: serverUrl ? `${serverUrl}/mcp` : null,
      docsUrl: normalizedBaseUrl,
      openApiUrl: serverUrl ? `${serverUrl}/api/openapi.json` : null,
      authRequired: true,
      authHeaderName: planningApiServer?.authHeaderName || 'x-open-git-control-token',
      authToken: authState.token,
      authTokenSource: authState.source,
      authTokenCreatedAt: authState.createdAt,
      authTokenExpiresAt: authState.expiresAt,
      authTokenPersistent: authState.persistent,
      authTokenManageable: authState.manageable,
      authTokenStorageAvailable: authState.storageAvailable,
      ...(planningApiError ? { error: planningApiError } : {}),
    };
  };

  console.log('--- MAIN PROCESS START ---');
  console.log('ELECTRON_RUN_AS_NODE:', process.env.ELECTRON_RUN_AS_NODE);

  enforceProductionCommandLineSecurity(isDev);

  handleNativeRequest(IpcChannel.PlanningApiGetInfo, async () => {
    return buildPlanningApiInfo();
  });

  handleNativeRequest(IpcChannel.PlanningApiGenerateToken, async (_event, lifetime: unknown) => {
    if (!isPlanningApiTokenLifetime(lifetime)) {
      throw new NativeMessageError('backend.planningApiAuth.invalidPlanningAPITokenLifetime');
    }
    generateSavedPlanningApiAuthToken(lifetime);
    return buildPlanningApiInfo();
  });

  handleNativeRequest(IpcChannel.PlanningApiClearSavedToken, async () => {
    clearSavedPlanningApiAuthToken();
    return buildPlanningApiInfo();
  });

  app.whenReady().then(() => {
    recordStartup('app-ready');
    stopSystemTools = registerSystemToolsHandlers({ isDev, mainProcessDir: __dirname });
    recordStartup('system-tools-started');
    const stopInitialToolLog = systemToolsService.onStatus((status) => {
      recordStartup('system-tools-status', Object.fromEntries(status.tools.map((tool) => [tool.id, tool.state])));
    });
    void systemToolsService
      .start()
      .then(() => recordStartup('system-tools-complete'))
      .catch((error) => console.error('[system-tools] Initial check failed:', error))
      .finally(stopInitialToolLog);
    app.setName(APP_DISPLAY_NAME);
    if (process.platform === 'win32') {
      app.setAppUserModelId(WINDOWS_APP_ID);
    }

    configureCodeCache(isDev);
    userNotesManager = new UserNotesManager();
    recordStartup('code-cache-ready');
    ({ repositoryRunService, disposeStorageMaintenance, disposeSecretScans } = setupIPC({
      gitService,
      githubService,
      aiService,
      secretScanService,
      commitStatsService,
      updaterManager,
      userNotesManager,
      readSettingsWithMigration,
      getGeminiApiKeyFromSecureStore,
      getOpenAiApiKeyFromSecureStore,
      buildDiagnosticsReport,
    }));
    recordStartup('ipc-ready');

    installAppSecurity({ isDev, mainProcessDir: __dirname });
    installHtmlPreviewProtocol();
    openMainWindowIfReady();
    if (app.isPackaged && !process.env.OGC_STARTUP_TEST_PROFILE) {
      BrowserWindow.getAllWindows()[0]?.webContents.once('did-finish-load', () => {
        void prepareRecoveryUpdater()
          .then(registerRecoveryShortcuts)
          .catch((error) => console.warn('[recovery-updater]', String(error)));
      });
    }
    const startupSettings = readSettingsWithMigration();
    updaterManager.configureAutoUpdates(startupSettings.autoUpdateEnabled, startupSettings.autoUpdateCheckEnabled);
    userNotesManager.setChecksEnabled(startupSettings.userNotesCheckEnabled);
    recordStartup('startup-services-ready');
    if (process.env.OPEN_GIT_CONTROL_API_DISABLED !== 'true') {
      void startPlanningApiServer({
        authTokenProvider: () => getPlanningApiAuthState().token,
        serverVersion: app.getVersion(),
      })
        .then((server) => {
          planningApiServer = server;
          planningApiError = null;
          console.log(`[planning-api] Listening at ${server.url}/api/`);
        })
        .catch((error) => {
          planningApiError = nativeErrorMessage(error);
          console.error('[planning-api] Failed to start:', error);
        });
    }

    app.on('activate', openMainWindowIfReady);
  });

  finishBeforeQuit(app, async () => {
    recordStartup('shutdown-cleanup-start');
    await flushMainWindowState();
    stopStartupDiagnostics();
    disposeSecretScans?.();
    await disposeStorageMaintenance?.();
    stopSystemTools?.();
    await systemToolsService.dispose();
    repositoryRunService?.dispose();
    updaterManager.dispose();
    await userNotesManager?.dispose();
    if (planningApiServer) {
      void planningApiServer.close().catch((error) => {
        console.error('[planning-api] Failed to stop:', error);
      });
    }
    await commitStatsService.dispose();
    await gitService.runner.close();
    recordStartup('shutdown-cleanup-complete');
    await flushStartupDiagnostics();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
