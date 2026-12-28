import { nativeMessage, readNativeLanguage } from './nativeMessage';
import { app, BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { ProgressInfo, UpdateInfo } from 'electron-updater';
import { CancellationToken } from 'builder-util-runtime';
import { IpcChannel } from '../../src/types/ipcContract';
import type { UpdaterStateDto, UpdaterStatusDto } from '../../src/types/appDtos';
import { formatUpdaterError, pendingReleaseFromError, waitForUpdaterState, withTimeout } from './updaterSupport';
import { fetchReleaseHistory, needsReleaseHistory, releaseNotesPatch, updateReleaseHistory } from './updaterReleaseHistory';
import { assertOfficialUpdateInfo, configureOfficialUpdaterSource } from './updaterSourcePolicy';
import { UpdaterRecoveryGuard } from './updaterRecoveryGuard';

export type UpdaterState = UpdaterStateDto;
export type UpdaterStatusPayload = UpdaterStatusDto;

const AUTO_UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
const UPDATER_DOWNLOAD_TIMEOUT_MS = 15 * 60 * 1000;
const UPDATER_STATE_WAIT_TIMEOUT_MS = 5 * 1000;

export class UpdaterManager {
  private autoUpdateInterval: NodeJS.Timeout | null = null;

  private automaticDownloadsEnabled = true;
  private automaticChecksEnabled = true;

  private updaterStatus: UpdaterStatusPayload;

  private activeDownloadCancellationToken: CancellationToken | null = null;

  private availableUpdateInfo: UpdateInfo | null = null;
  private historyRequest = new AbortController();
  private readonly recoveryGuard = new UpdaterRecoveryGuard((blocked) => {
    if (blocked) this.activeDownloadCancellationToken?.cancel();
    autoUpdater.autoInstallOnAppQuit = !blocked && this.automaticChecksEnabled && this.automaticDownloadsEnabled && process.platform !== 'darwin';
    this.setUpdaterStatus({ recoveryActive: blocked });
  });

  constructor(private readonly isDev: boolean) {
    this.updaterStatus = {
      isSupported: !isDev,
      state: 'idle',
      currentVersion: app.getVersion(),
      availableVersion: null,
      downloaded: false,
      downloadPercent: null,
      bytesPerSecond: null,
      transferred: null,
      total: null,
      lastCheckedAt: null,
      releaseNotes: null,
      error: null,
    };
  }

  getStatus(): UpdaterStatusPayload {
    return {
      ...this.updaterStatus,
      currentVersion: app.getVersion(),
    };
  }

  private emitUpdaterEvent(): void {
    for (const browserWindow of BrowserWindow.getAllWindows()) {
      browserWindow.webContents.send(IpcChannel.UpdaterEvent, this.updaterStatus);
    }
  }

  private setUpdaterStatus(patch: Partial<UpdaterStatusPayload>): void {
    this.updaterStatus = {
      ...this.updaterStatus,
      ...patch,
    };
    this.emitUpdaterEvent();
  }

  private async supplementReleaseHistory(info: UpdateInfo): Promise<void> {
    const { currentVersion, releaseHistory = [] } = this.updaterStatus;
    const { signal } = this.historyRequest;
    if (signal.aborted || !needsReleaseHistory(currentVersion, releaseHistory)) return;
    const extra = await fetchReleaseHistory(currentVersion, info.version, signal, (url, init) => autoUpdater.netSession.fetch(url, init));
    const status = this.updaterStatus;
    if (
      !extra.length ||
      signal.aborted ||
      this.availableUpdateInfo !== info ||
      status.availableVersion !== info.version ||
      !['update-available', 'downloading', 'downloaded'].includes(status.state)
    )
      return;
    // The download can complete before the release list arrives. Preserve its latest notes.
    const existing = status.releaseHistory ?? [];
    const history = updateReleaseHistory(currentVersion, info.version, null, [...existing, ...extra]);
    if (history.length !== existing.length || history.some((entry, index) => entry.notes !== existing[index].notes)) {
      this.setUpdaterStatus({ releaseHistory: history, releaseNotes: history[0]?.notes ?? null });
    }
  }

  private clearAutoUpdateInterval(): void {
    if (this.autoUpdateInterval) {
      clearInterval(this.autoUpdateInterval);
      this.autoUpdateInterval = null;
    }
  }

  private ensureUpdateCheckInterval(): void {
    if (this.autoUpdateInterval || !this.automaticChecksEnabled) return;
    this.autoUpdateInterval = setInterval(() => {
      if (this.automaticChecksEnabled) void this.checkForAppUpdates();
    }, AUTO_UPDATE_CHECK_INTERVAL_MS);
    this.autoUpdateInterval.unref();
  }

  private maybeDownloadAvailableUpdate(): void {
    if (!this.automaticChecksEnabled || !this.automaticDownloadsEnabled || !this.updaterStatus.isSupported) return;
    if (this.updaterStatus.state !== 'update-available') return;

    void this.downloadAvailableUpdate();
  }

  private applyUpdaterFailure(error: unknown): { releasePending: boolean; error?: string } {
    const pendingRelease = pendingReleaseFromError(error);
    if (pendingRelease) {
      this.historyRequest.abort();
      this.setUpdaterStatus({
        state: 'release-pending',
        availableVersion: pendingRelease.version,
        releaseNotes: null,
        releaseHistory: [],
        error: null,
        downloaded: false,
        downloadPercent: null,
        bytesPerSecond: null,
        transferred: null,
        total: null,
        lastCheckedAt: Date.now(),
      });
      return { releasePending: true };
    }

    const message = formatUpdaterError(error, readNativeLanguage());
    this.setUpdaterStatus({
      state: 'error',
      error: message,
      lastCheckedAt: Date.now(),
    });
    return { releasePending: false, error: message };
  }

  private waitForUpdaterState(targetStates: UpdaterState[], timeoutMs: number): Promise<UpdaterStatusPayload> {
    return waitForUpdaterState(() => this.updaterStatus, targetStates, timeoutMs);
  }

  private async waitForOneClickDownload(): Promise<{ success: boolean; action?: 'downloaded'; error?: string }> {
    let stateAfterDownload: UpdaterStatusPayload;
    try {
      stateAfterDownload = await this.waitForUpdaterState(['downloaded', 'error'], UPDATER_DOWNLOAD_TIMEOUT_MS);
    } catch (error: unknown) {
      // This caller may only be observing a download that was started by an
      // automatic update check. Do not overwrite its still-valid progress
      // state just because the caller stopped waiting.
      return { success: false, error: formatUpdaterError(error, readNativeLanguage()) };
    }

    if (stateAfterDownload.state === 'downloaded') {
      return { success: true, action: 'downloaded' };
    }

    return { success: false, error: stateAfterDownload.error || nativeMessage('updater.downloadFailed') };
  }

  private markChecking(): void {
    this.setUpdaterStatus({
      state: 'checking',
      currentVersion: app.getVersion(),
      lastCheckedAt: Date.now(),
      error: null,
      downloadPercent: null,
      bytesPerSecond: null,
      transferred: null,
      total: null,
      downloaded: false,
    });
  }

  async checkForAppUpdates(): Promise<{ success: boolean; error?: string }> {
    if (!this.isDev && this.recoveryGuard.refresh()) return { success: false, error: nativeMessage('updater.recoveryBusy') };
    if (!this.updaterStatus.isSupported) {
      return { success: false, error: nativeMessage('updater.installedOnly') };
    }

    if (this.updaterStatus.state === 'checking' || this.updaterStatus.state === 'downloading' || this.updaterStatus.state === 'downloaded') {
      return { success: true };
    }

    this.historyRequest.abort();
    this.historyRequest = new AbortController();
    this.markChecking();

    try {
      // electron-updater does not expose a cancellation token for the network
      // request performed by checkForUpdates(). Await the real operation
      // instead of reporting a timeout while it continues in the background.
      await autoUpdater.checkForUpdates();
      if (this.getStatus().state === 'error') return { success: false, error: this.updaterStatus.error || nativeMessage('updater.checkFailed') };
      return { success: true };
    } catch (error: unknown) {
      const failure = this.applyUpdaterFailure(error);
      return failure.releasePending ? { success: true } : { success: false, error: failure.error };
    }
  }

  async downloadAvailableUpdate(): Promise<{ success: boolean; error?: string }> {
    if (!this.isDev && this.recoveryGuard.refresh()) return { success: false, error: nativeMessage('updater.recoveryBusy') };
    if (!this.updaterStatus.isSupported) {
      return { success: false, error: nativeMessage('updater.installedOnly') };
    }

    if (this.updaterStatus.state === 'downloaded' || this.updaterStatus.state === 'downloading') {
      return { success: true };
    }

    if (this.updaterStatus.state !== 'update-available') {
      return { success: false, error: nativeMessage('updater.unavailable') };
    }

    try {
      assertOfficialUpdateInfo(this.availableUpdateInfo, process.platform, readNativeLanguage());
    } catch (error) {
      return { success: false, error: this.applyUpdaterFailure(error).error };
    }

    this.setUpdaterStatus({
      state: 'downloading',
      downloadPercent: 0,
      bytesPerSecond: null,
      transferred: null,
      total: null,
      error: null,
    });

    const cancellationToken = new CancellationToken();
    this.activeDownloadCancellationToken?.cancel();
    this.activeDownloadCancellationToken?.dispose();
    this.activeDownloadCancellationToken = cancellationToken;
    try {
      await withTimeout(autoUpdater.downloadUpdate(cancellationToken), UPDATER_DOWNLOAD_TIMEOUT_MS, nativeMessage('updater.timeout'), () =>
        cancellationToken.cancel(),
      );
      return { success: true };
    } catch (error: unknown) {
      if (cancellationToken.cancelled && !this.automaticChecksEnabled) {
        this.setUpdaterStatus({ state: 'update-available', error: null, downloadPercent: null });
        return { success: false, error: nativeMessage('updater.cancelled') };
      }
      const message = formatUpdaterError(error, readNativeLanguage());
      this.setUpdaterStatus({
        state: 'error',
        error: message,
      });
      return { success: false, error: message };
    } finally {
      if (this.activeDownloadCancellationToken === cancellationToken) {
        this.activeDownloadCancellationToken = null;
      }
      cancellationToken.dispose();
    }
  }

  installDownloadedUpdate(): { success: boolean; error?: string } {
    if (!this.isDev && this.recoveryGuard.refresh()) return { success: false, error: nativeMessage('updater.recoveryBusy') };
    if (!this.updaterStatus.isSupported) {
      return { success: false, error: nativeMessage('updater.installedOnly') };
    }

    if (this.updaterStatus.state !== 'downloaded') {
      return { success: false, error: nativeMessage('updater.notDownloaded') };
    }

    setImmediate(() => {
      if (this.recoveryGuard.refresh()) return;
      autoUpdater.quitAndInstall(false, true);
    });

    return { success: true };
  }

  async runOneClickUpdate(): Promise<{ success: boolean; action?: 'no-update' | 'release-pending' | 'downloaded'; error?: string }> {
    if (!this.isDev && this.recoveryGuard.refresh()) return { success: false, error: nativeMessage('updater.recoveryBusy') };
    if (!this.updaterStatus.isSupported) {
      return { success: false, error: nativeMessage('updater.installedOnly') };
    }

    if (this.updaterStatus.state === 'downloaded') {
      return { success: true, action: 'downloaded' };
    }

    if (this.updaterStatus.state === 'downloading') {
      return this.waitForOneClickDownload();
    }

    let stateAfterCheck: UpdaterStatusPayload;

    if (this.updaterStatus.state === 'update-available') {
      stateAfterCheck = this.updaterStatus;
    } else {
      const checkResult = await this.checkForAppUpdates();
      if (!checkResult.success) {
        return checkResult;
      }

      try {
        stateAfterCheck = await this.waitForUpdaterState(
          ['no-update', 'release-pending', 'update-available', 'downloading', 'downloaded', 'error'],
          UPDATER_STATE_WAIT_TIMEOUT_MS,
        );
      } catch (error: unknown) {
        // electron-updater can complete its check promise before DNS/network
        // work emits the terminal state. The short UI wait is not a failed
        // update check, so keep the live `checking` status and let its event
        // settle it instead of recording a false permanent error.
        if (this.updaterStatus.state === 'checking') return { success: true };
        const message = formatUpdaterError(error, readNativeLanguage());
        this.setUpdaterStatus({
          state: 'error',
          error: message,
          lastCheckedAt: Date.now(),
        });
        return { success: false, error: message };
      }
    }

    if (stateAfterCheck.state === 'no-update') {
      return { success: true, action: 'no-update' };
    }

    if (stateAfterCheck.state === 'release-pending') {
      return { success: true, action: 'release-pending' };
    }

    if (stateAfterCheck.state === 'downloaded') {
      return { success: true, action: 'downloaded' };
    }

    if (stateAfterCheck.state === 'downloading') {
      return this.waitForOneClickDownload();
    }

    if (stateAfterCheck.state === 'error') {
      return { success: false, error: stateAfterCheck.error || nativeMessage('updater.checkFailed') };
    }

    const downloadResult = await this.downloadAvailableUpdate();
    if (!downloadResult.success) {
      return downloadResult;
    }

    return this.waitForOneClickDownload();
  }

  setAutoUpdatesEnabled(enabled: boolean): void {
    this.automaticDownloadsEnabled = enabled;

    if (!this.updaterStatus.isSupported) {
      return;
    }

    // Squirrel.Mac cannot undo native update staging. Defer it until an
    // explicit install request so disabling updates can still skip the update.
    autoUpdater.autoInstallOnAppQuit = enabled && this.automaticChecksEnabled && process.platform !== 'darwin' && !this.recoveryGuard.refresh();
    if (!this.automaticChecksEnabled) return;
    this.ensureUpdateCheckInterval();

    if (enabled && this.updaterStatus.state === 'update-available') {
      this.maybeDownloadAvailableUpdate();
      return;
    }

    if (this.updaterStatus.state === 'idle' || this.updaterStatus.state === 'no-update' || this.updaterStatus.state === 'error') {
      void this.checkForAppUpdates();
    }
  }

  setAutomaticChecksEnabled(enabled: boolean): void {
    this.automaticChecksEnabled = enabled;
    if (!enabled) {
      this.clearAutoUpdateInterval();
      this.historyRequest.abort();
      this.activeDownloadCancellationToken?.cancel();
      autoUpdater.autoInstallOnAppQuit = false;
    } else {
      this.setAutoUpdatesEnabled(this.automaticDownloadsEnabled);
    }
  }

  configureAutoUpdates(autoUpdatesEnabled = true, automaticChecksEnabled = true): void {
    this.automaticDownloadsEnabled = autoUpdatesEnabled;
    this.automaticChecksEnabled = automaticChecksEnabled;

    if (this.isDev) {
      this.setUpdaterStatus({
        isSupported: false,
        currentVersion: app.getVersion(),
        state: 'idle',
        error: null,
      });
      return;
    }

    autoUpdater.autoDownload = false;
    this.recoveryGuard.start();
    configureOfficialUpdaterSource(autoUpdater);

    autoUpdater.on('checking-for-update', () => this.markChecking());

    autoUpdater.on('update-available', (info: UpdateInfo) => {
      try {
        assertOfficialUpdateInfo(info, process.platform, readNativeLanguage());
        this.availableUpdateInfo = info;
      } catch (error) {
        this.availableUpdateInfo = null;
        this.applyUpdaterFailure(error);
        return;
      }
      this.setUpdaterStatus({
        state: 'update-available',
        ...releaseNotesPatch(this.updaterStatus, info),
        error: null,
        downloaded: false,
      });
      void this.supplementReleaseHistory(info);
      this.maybeDownloadAvailableUpdate();
    });

    autoUpdater.on('update-not-available', () => {
      this.historyRequest.abort();
      this.setUpdaterStatus({
        state: 'no-update',
        availableVersion: null,
        releaseNotes: null,
        releaseHistory: [],
        downloaded: false,
        downloadPercent: null,
        bytesPerSecond: null,
        transferred: null,
        total: null,
        error: null,
        lastCheckedAt: Date.now(),
      });
    });

    autoUpdater.on('download-progress', (progress: ProgressInfo) => {
      this.setUpdaterStatus({
        state: 'downloading',
        downloadPercent: Number.isFinite(progress.percent) ? progress.percent : 0,
        bytesPerSecond: progress.bytesPerSecond,
        transferred: progress.transferred,
        total: progress.total,
        error: null,
      });
    });

    autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
      this.setUpdaterStatus({
        state: 'downloaded',
        ...releaseNotesPatch(this.updaterStatus, info),
        downloaded: true,
        downloadPercent: 100,
        error: null,
      });
    });

    autoUpdater.on('error', (error: Error) => {
      if (!this.automaticChecksEnabled && this.activeDownloadCancellationToken?.cancelled) return;
      this.applyUpdaterFailure(error);
    });

    this.setAutoUpdatesEnabled(autoUpdatesEnabled);
  }

  dispose(): void {
    this.historyRequest.abort();
    this.recoveryGuard.dispose();
    this.clearAutoUpdateInterval();
    this.activeDownloadCancellationToken?.cancel();
    this.activeDownloadCancellationToken?.dispose();
    this.activeDownloadCancellationToken = null;
  }
}
