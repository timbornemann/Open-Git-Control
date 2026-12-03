import { nativeMessage } from './nativeMessage';
import type { AppSettings } from '../settings';
import { DEFAULT_SETTINGS, normalizeSettings } from '../settings';
import { normalizeGeminiApiKey, readSavedGeminiApiKey, readSavedOpenAiApiKey, saveGeminiApiKeySecurely } from './secureStore';
import { writeTextFileAtomically } from './atomicFile';
import { secretScanAllowlistMigration } from './repositorySecretScanAllowlist';
import { readStoreData } from './repoStore';
import { getSettingsPath, readSettingsFile, rememberNativeLanguage, type RawSettingsWithLegacyKey } from './settingsFile';

export function readSettings(): AppSettings {
  return normalizeSettings(readSettingsFile().settings);
}

export function writeSettings(settings: AppSettings, legacyGeminiKey: 'preserve' | 'remove' = 'preserve'): void {
  const raw = readSettingsFile('update').settings;
  captureLegacyAllowlist(raw);
  const normalized = normalizeSettings(settings);
  // Only an existing legacy file can supply a plaintext key. Keep it until migration succeeds or the user explicitly changes it.
  const stored = legacyGeminiKey === 'preserve' && normalizeGeminiApiKey(raw?.geminiApiKey) ? { ...normalized, geminiApiKey: raw?.geminiApiKey } : normalized;
  writeTextFileAtomically(getSettingsPath(), JSON.stringify(stored, null, 2));
  rememberNativeLanguage(normalized.language);
}

export function readSettingsWithMigration(access: 'read' | 'update' = 'read'): AppSettings {
  const file = readSettingsFile(access);
  if (file.status === 'unreadable') return { ...DEFAULT_SETTINGS };
  const rawSettings = file.settings;
  captureLegacyAllowlist(rawSettings);
  let settings = normalizeSettings(rawSettings);
  const legacyGeminiApiKey = normalizeGeminiApiKey(rawSettings?.geminiApiKey);
  let dirty = Boolean(rawSettings && Object.prototype.hasOwnProperty.call(rawSettings, 'secretScanAllowlist'));
  let retainLegacyGeminiApiKey = false;

  if (legacyGeminiApiKey) {
    const savedSecurely = saveGeminiApiKeySecurely(legacyGeminiApiKey);
    if (savedSecurely) {
      settings = normalizeSettings({
        ...(rawSettings || {}),
        hasGeminiApiKey: true,
        hasOpenAiApiKey: settings.hasOpenAiApiKey,
      });
      dirty = true;
    } else {
      // Do not rewrite the settings file until the credential reached secure
      // storage. Rewriting normalized settings here would silently discard the
      // only remaining copy of a legacy key on systems without a keyring.
      retainLegacyGeminiApiKey = true;
    }
  } else if (rawSettings && Object.prototype.hasOwnProperty.call(rawSettings, 'geminiApiKey')) {
    settings = normalizeSettings({
      ...rawSettings,
      hasGeminiApiKey: settings.hasGeminiApiKey,
      hasOpenAiApiKey: settings.hasOpenAiApiKey,
    });
    dirty = true;
  }

  const hasSavedGeminiKey = Boolean(readSavedGeminiApiKey());
  if (settings.hasGeminiApiKey !== hasSavedGeminiKey) {
    settings = normalizeSettings({ ...settings, hasGeminiApiKey: hasSavedGeminiKey });
    dirty = true;
  }

  const hasSavedOpenAiKey = Boolean(readSavedOpenAiApiKey());
  if (settings.hasOpenAiApiKey !== hasSavedOpenAiKey) {
    settings = normalizeSettings({ ...settings, hasOpenAiApiKey: hasSavedOpenAiKey });
    dirty = true;
  }

  if (dirty && !retainLegacyGeminiApiKey) {
    writeSettings(settings, legacyGeminiApiKey ? 'remove' : 'preserve');
  }

  return settings;
}

function captureLegacyAllowlist(rawSettings: RawSettingsWithLegacyKey | null): void {
  if (!rawSettings || !Object.prototype.hasOwnProperty.call(rawSettings, 'secretScanAllowlist')) return;
  const stored = readStoreData();
  secretScanAllowlistMigration.capture(rawSettings.secretScanAllowlist, [
    ...stored.repos.map((repo) => repo.path),
    ...(stored.activeRepo ? [stored.activeRepo] : []),
  ]);
}

export function getGeminiApiKeyFromSecureStore(): string {
  const key = readSavedGeminiApiKey();
  if (!key) {
    throw new Error(nativeMessage('provider.saveKey', { provider: 'Gemini' }));
  }
  return key;
}

export function getOpenAiApiKeyFromSecureStore(): string {
  const key = readSavedOpenAiApiKey();
  if (!key) {
    throw new Error(nativeMessage('provider.saveKey', { provider: 'OpenAI' }));
  }
  return key;
}
