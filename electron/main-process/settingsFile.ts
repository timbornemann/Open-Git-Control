import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { DEFAULT_LANGUAGE, isAppLanguage, type AppLanguage } from '../../src/shared/languages';
import { resolveSystemLanguage } from '../../src/shared/preferredLanguage';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import type { AppSettings } from '../settings';

export type RawSettingsWithLegacyKey = Partial<AppSettings> & { geminiApiKey?: unknown; secretScanAllowlist?: unknown };
type SettingsFile = { status: 'valid'; settings: RawSettingsWithLegacyKey } | { status: 'missing' | 'unreadable'; settings: null };
const settingsDecoder = new TextDecoder('utf-8', { fatal: true });

let nativeLanguage: AppLanguage | undefined;

function getSystemLanguage(): AppLanguage {
  try {
    const preferred = app.getPreferredSystemLanguages();
    if (preferred.length) return resolveSystemLanguage(preferred);
  } catch {
    // The preference list can be unavailable during early startup.
  }
  try {
    return resolveSystemLanguage([app.getSystemLocale()]);
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export function rememberNativeLanguage(language: unknown): void {
  nativeLanguage = isAppLanguage(language) ? language : getSystemLanguage();
}

export function readNativeLanguage(): AppLanguage {
  if (nativeLanguage === undefined) readSettingsFile();
  return nativeLanguage ?? DEFAULT_LANGUAGE;
}

export function getSettingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json');
}

export function readSettingsFile(access: 'read' | 'update' = 'read'): SettingsFile {
  try {
    const raw = fs.readFileSync(getSettingsPath());
    const settings = JSON.parse(settingsDecoder.decode(raw));
    if (settings !== null && typeof settings === 'object' && !Array.isArray(settings)) {
      rememberNativeLanguage(settings.language);
      return { status: 'valid', settings };
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      rememberNativeLanguage(undefined);
      return { status: 'missing', settings: null };
    }
  }
  if (nativeLanguage === undefined) rememberNativeLanguage(undefined);
  if (access === 'update') throw new NativeMessageError('backend.repoSettings.settingsFileUnreadable', { path: getSettingsPath() });
  return { status: 'unreadable', settings: null };
}
