import { handleNativeRequest } from '../handleNativeRequest';
import { nativeErrorMessage } from '../nativeMessage';
import { NativeMessageError } from '../../../src/shared/nativeTranslation';
import { app } from 'electron';
import type { AppSettings } from '../../settings';
import { normalizeSettings } from '../../settings';
import { validateShortcutOverrides } from '../../../src/shared/keyboardShortcuts';
import type { StoredData } from '../repoStore';
import { readStoreData, writeStoreData, mutateRepositoryStore } from '../repoStore';
import type { RepositoryMutation } from '../../../src/shared/ipc/storageMaintenance';
import { IpcChannel } from '../../../src/types/ipcContract';
import {
  clearSavedGeminiApiKeySecurely,
  clearSavedGithubTokenSecurely,
  clearSavedOpenAiApiKeySecurely,
  normalizeGeminiApiKey,
  normalizeOpenAiApiKey,
  saveGeminiApiKeySecurely,
  saveOpenAiApiKeySecurely,
} from '../secureStore';
import { readSettingsWithMigration, writeSettings } from '../settingsStore';
import type { UpdaterManager } from '../updaterManager';
import type { UserNotesManager } from '../UserNotesManager';
import type { GitHubService } from '../../GitHubService';
import { clearGithubCatalogCache } from '../githubCatalogCache';

type RegisterRepoSettingsHandlersDeps = {
  updaterManager: UpdaterManager;
  userNotesManager?: Pick<UserNotesManager, 'setChecksEnabled'>;
  githubService: Pick<GitHubService, 'logout'>;
  canonicalize?: (operation: Extract<RepositoryMutation, { kind: 'canonicalize' }>) => Promise<StoredData>;
};

function getEndpointOrigin(value: string): string {
  try {
    return new URL(value).origin;
  } catch {
    return '';
  }
}

function getValidOpenAiEndpointOrigin(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol.toLowerCase() !== 'https:' || parsed.username || parsed.password) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function registerRepoSettingsHandlers({ updaterManager, userNotesManager, githubService, canonicalize }: RegisterRepoSettingsHandlersDeps): void {
  handleNativeRequest(IpcChannel.ReposGetStored, async () => {
    return readStoreData();
  });

  handleNativeRequest(IpcChannel.ReposSetStored, async (_event: any, data: StoredData) => {
    if ((data.revision || 0) !== (readStoreData().revision || 0))
      throw new NativeMessageError('backend.repoSettings.repositoryRegistryChangedReloadItBeforeSaving');
    writeStoreData(data);
    return true;
  });

  handleNativeRequest(IpcChannel.ReposMutate, async (_event, operation: RepositoryMutation) => {
    try {
      return { success: true, data: operation?.kind === 'canonicalize' && canonicalize ? await canonicalize(operation) : mutateRepositoryStore(operation) };
    } catch (error) {
      return { success: false, error: nativeErrorMessage(error) };
    }
  });

  handleNativeRequest(IpcChannel.SettingsGet, async () => {
    return readSettingsWithMigration();
  });

  handleNativeRequest(IpcChannel.SettingsSet, async (_event: any, partial: Partial<AppSettings>) => {
    if (Object.prototype.hasOwnProperty.call(partial, 'keyboardShortcuts') && validateShortcutOverrides(partial.keyboardShortcuts)) {
      throw new NativeMessageError('backend.repoSettings.invalidConflictingKeyboardShortcuts');
    }
    const current = readSettingsWithMigration('update');
    const partialWithoutSecrets = { ...partial } as Partial<AppSettings> & {
      geminiApiKey?: unknown;
      hasGeminiApiKey?: unknown;
      openAiApiKey?: unknown;
      hasOpenAiApiKey?: unknown;
    };
    delete partialWithoutSecrets.geminiApiKey;
    delete partialWithoutSecrets.hasGeminiApiKey;
    delete partialWithoutSecrets.openAiApiKey;
    delete partialWithoutSecrets.hasOpenAiApiKey;

    const hasOpenAiBaseUrlUpdate = Object.prototype.hasOwnProperty.call(partialWithoutSecrets, 'openAiBaseUrl');
    const requestedOpenAiOrigin = getValidOpenAiEndpointOrigin(partialWithoutSecrets.openAiBaseUrl);
    // Invalid/incomplete endpoint text is not a request to reset to the
    // default. Retain both the configured endpoint and its bound credential.
    if (hasOpenAiBaseUrlUpdate && requestedOpenAiOrigin === null) {
      delete partialWithoutSecrets.openAiBaseUrl;
    }

    let next = normalizeSettings({
      ...current,
      ...partialWithoutSecrets,
      hasGeminiApiKey: current.hasGeminiApiKey,
      hasOpenAiApiKey: current.hasOpenAiApiKey,
    });

    // A saved key belongs to the endpoint the user explicitly configured it
    // for. Do not carry it over to another host (or back to the default) where
    // it could otherwise be sent without a fresh user action.
    const githubHostChanged = next.githubHost !== current.githubHost;
    if (githubHostChanged) {
      // Deleting the host-bound credential is the commit precondition. If it
      // fails, leave both persisted settings and the live session untouched.
      clearSavedGithubTokenSecurely();
    }
    if (requestedOpenAiOrigin !== null && requestedOpenAiOrigin !== getEndpointOrigin(current.openAiBaseUrl)) {
      clearSavedOpenAiApiKeySecurely();
      next = normalizeSettings({ ...next, hasOpenAiApiKey: false });
    }

    writeSettings(next);
    if (githubHostChanged) {
      githubService.logout();
      void clearGithubCatalogCache();
    }
    if (!next.autoUpdateCheckEnabled && current.autoUpdateCheckEnabled !== false) {
      updaterManager.setAutomaticChecksEnabled(false);
    }
    if (next.autoUpdateEnabled !== current.autoUpdateEnabled) {
      updaterManager.setAutoUpdatesEnabled(next.autoUpdateEnabled);
    }
    if (next.autoUpdateCheckEnabled && current.autoUpdateCheckEnabled === false) {
      updaterManager.setAutomaticChecksEnabled(true);
    }
    if (next.userNotesCheckEnabled !== (current.userNotesCheckEnabled !== false)) {
      userNotesManager?.setChecksEnabled(next.userNotesCheckEnabled);
    }
    return next;
  });

  handleNativeRequest(IpcChannel.SettingsSetGeminiApiKey, async (_event: any, apiKey: unknown) => {
    const normalized = normalizeGeminiApiKey(apiKey);
    const current = readSettingsWithMigration('update');
    const saved = saveGeminiApiKeySecurely(normalized);
    if (normalized && !saved) {
      throw new NativeMessageError('backend.repoSettings.osBackedEncryptionNotAvailableGeminiAPIKey');
    }
    const next = normalizeSettings({
      ...current,
      hasGeminiApiKey: Boolean(normalized),
    });
    writeSettings(next, 'remove');
    return next;
  });

  handleNativeRequest(IpcChannel.SettingsClearGeminiApiKey, async () => {
    const current = readSettingsWithMigration('update');
    clearSavedGeminiApiKeySecurely();
    const next = normalizeSettings({ ...current, hasGeminiApiKey: false });
    writeSettings(next, 'remove');
    return next;
  });

  handleNativeRequest(IpcChannel.SettingsSetOpenAiApiKey, async (_event: any, apiKey: unknown) => {
    const normalized = normalizeOpenAiApiKey(apiKey);
    const current = readSettingsWithMigration('update');
    const saved = saveOpenAiApiKeySecurely(normalized);
    if (normalized && !saved) {
      throw new NativeMessageError('backend.repoSettings.osBackedEncryptionNotAvailableOpenAIAPIKey');
    }
    const next = normalizeSettings({
      ...current,
      hasOpenAiApiKey: Boolean(normalized),
    });
    writeSettings(next);
    return next;
  });

  handleNativeRequest(IpcChannel.SettingsClearOpenAiApiKey, async () => {
    const current = readSettingsWithMigration('update');
    clearSavedOpenAiApiKeySecurely();
    const next = normalizeSettings({ ...current, hasOpenAiApiKey: false });
    writeSettings(next);
    return next;
  });

  handleNativeRequest(IpcChannel.AppGetVersion, async () => {
    return app.getVersion();
  });
}
