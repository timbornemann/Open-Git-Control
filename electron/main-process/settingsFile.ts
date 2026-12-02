import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { normalizeAppLanguage, type AppLanguage } from '../../src/shared/languages';
import type { AppSettings } from '../settings';

export type RawSettingsWithLegacyKey = Partial<AppSettings> & { geminiApiKey?: unknown; secretScanAllowlist?: unknown };

let nativeLanguage: AppLanguage | undefined;

export function rememberNativeLanguage(language: unknown): void {
  nativeLanguage = normalizeAppLanguage(language);
}

export function readNativeLanguage(): AppLanguage {
  if (nativeLanguage === undefined) readRawSettings();
  return nativeLanguage ?? normalizeAppLanguage(undefined);
}

export function getSettingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json');
}

export function readRawSettings(): RawSettingsWithLegacyKey | null {
  try {
    const raw = fs.readFileSync(getSettingsPath(), 'utf-8');
    const settings = JSON.parse(raw) as RawSettingsWithLegacyKey | null;
    rememberNativeLanguage(settings?.language);
    return settings;
  } catch {
    rememberNativeLanguage(undefined);
    return null;
  }
}
