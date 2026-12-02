import { normalizeRepositoryRelativePath } from '../../git/RepositoryPathSafety';
import { createAbortError } from '../../git/GitProcessTypes';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { expect, it, vi } from 'vitest';
import { NativeMessageError, nativeText } from '../../../src/shared/nativeTranslation';
import { nativeErrorMessage, nativeMessage } from '../nativeMessage';
import { rememberNativeLanguage } from '../settingsFile';
import { readSettings, writeSettings } from '../settingsStore';

const { getPath } = vi.hoisted(() => ({ getPath: vi.fn() }));
vi.mock('electron', () => ({ app: { getPath } }));

it('reads the saved language once and follows subsequent settings reads and writes', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ogc-native-language-'));
  const settingsFile = path.join(directory, 'settings.json');
  try {
    getPath.mockReturnValue(directory);
    fs.writeFileSync(settingsFile, JSON.stringify({ language: 'de' }));
    expect(nativeMessage('actions.cancel')).toBe('Abbrechen');
    const lookupCount = getPath.mock.calls.length;
    expect(lookupCount).toBeGreaterThan(0);
    expect(nativeMessage('actions.cancel')).toBe('Abbrechen');
    expect(getPath).toHaveBeenCalledTimes(lookupCount);

    writeSettings({ ...readSettings(), language: 'en' });
    expect(nativeMessage('actions.cancel')).toBe('Cancel');
    fs.writeFileSync(settingsFile, JSON.stringify({ language: 'de' }));
    readSettings();
    expect(nativeMessage('actions.cancel')).toBe('Abbrechen');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

it('renders an application error in the current language and preserves its diagnostic text and arguments', () => {
  const error = new NativeMessageError('schema.invalid', { detail: 'Details {literal}' });
  try {
    rememberNativeLanguage('de');
    expect(nativeErrorMessage(error)).toBe('Ungültiges JSON-Schema: Details {literal}');
    expect(error.message).toBe('Invalid JSON Schema: Details {literal}');
    expect(nativeErrorMessage(new Error('fatal: external {diagnostic}'))).toBe('fatal: external {diagnostic}');

    rememberNativeLanguage('en');
    expect(nativeErrorMessage(error)).toBe(error.message);
  } finally {
    rememberNativeLanguage('en');
  }
});

it('inflects the finding count and file count independently', () => {
  expect(nativeText('de', 'secretScan.hits', { count: 2, fileCount: 1 })).toBe('Der Secret-Scan hat 2 Treffer in 1 Datei gefunden.');
  expect(nativeText('en', 'secretScan.hits', { count: 1, fileCount: 1 })).toBe('Secret scan found 1 hit in 1 file.');
  expect(nativeText('en', 'secretScan.hits', { count: 2, fileCount: 2 })).toBe('Secret scan found 2 hits in 2 files.');
});

it('renders nested application errors in the requested language and preserves the English diagnostic chain', () => {
  const cause = new NativeMessageError('gitError.unknown');
  const error = new NativeMessageError('schema.invalid', { detail: cause });
  expect(error.message).toBe('Invalid JSON Schema: Unknown git error');
  expect(nativeErrorMessage(error, 'de')).toBe('Ungültiges JSON-Schema: Unbekannter Git-Fehler');
  expect(nativeErrorMessage(error, 'en')).toBe(error.message);
});

it('translates the parameter and the error together and preserves caller-provided labels', () => {
  const errorFor = (label?: string) => {
    try {
      normalizeRepositoryRelativePath('', label);
    } catch (error) {
      return error;
    }
  };
  const error = errorFor();
  expect(nativeErrorMessage(error, 'en')).toBe('File path is required.');
  expect(nativeErrorMessage(error, 'de')).toBe('Dateipfad ist erforderlich.');
  expect(nativeErrorMessage(errorFor('custom/{path}'), 'de')).toBe('custom/{path} ist erforderlich.');
});

it('localizes a Git cancellation and retains the abort error name', () => {
  const error = createAbortError('backend.gitScheduler.gitOperationAborted');
  expect(error.name).toBe('AbortError');
  expect(nativeErrorMessage(error, 'de')).toBe(nativeText('de', 'backend.gitScheduler.gitOperationAborted'));
  expect(nativeErrorMessage(error, 'en')).toBe('Git operation was aborted.');
});
