import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { IpcChannel } from '../../../../src/types/ipcContract';
import { DEFAULT_SETTINGS, type AppSettings } from '../../../settings';
import { readSettings, writeSettings } from '../../settingsStore';
import { readNativeLanguage } from '../../settingsFile';
import { registerRepoSettingsHandlers } from '../registerRepoSettingsHandlers';

const state = vi.hoisted(() => ({
  userData: '',
  preferred: ['en-US'],
  keyringAvailable: true,
  handlers: new Map<string, (...args: unknown[]) => Promise<AppSettings>>(),
}));
vi.mock('electron', () => ({
  app: { getPath: () => state.userData, getPreferredSystemLanguages: () => state.preferred, getSystemLocale: () => 'de-AT' },
  ipcMain: { handle: (channel: string, handler: (...args: unknown[]) => Promise<AppSettings>) => state.handlers.set(channel, handler) },
  safeStorage: {
    isEncryptionAvailable: () => state.keyringAvailable,
    getSelectedStorageBackend: () => 'gnome_libsecret',
    encryptString: (value: string) => Buffer.from(value),
    decryptString: (value: Buffer) => value.toString(),
  },
}));
vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof fs>();
  return { ...actual, readFileSync: vi.fn(actual.readFileSync) };
});

const settingsPath = () => path.join(state.userData, 'settings.json');
const stored = () => fs.readFileSync(settingsPath(), 'utf8');
const invoke = (channel: IpcChannel, ...args: unknown[]) => state.handlers.get(channel)!({}, ...args);
const logout = vi.fn();

beforeEach(() => {
  state.userData = fs.mkdtempSync(path.join(os.tmpdir(), 'ogc-settings-recovery-'));
  state.preferred = ['en-US'];
  state.keyringAvailable = true;
  logout.mockClear();
  registerRepoSettingsHandlers({ updaterManager: {} as never, githubService: { logout } });
});
afterEach(() => {
  fs.rmSync(state.userData, { recursive: true, force: true });
  state.handlers.clear();
});

it.each(['{"language":"de",', 'null', '[]', '"data"', 'false'])('preserves invalid settings %s during startup, migration and save', async (invalid) => {
  fs.writeFileSync(settingsPath(), invalid);
  fs.writeFileSync(path.join(state.userData, 'openai-api-key.bin'), 'existing-openai');
  expect(readSettings()).toEqual(DEFAULT_SETTINGS);
  await expect(invoke(IpcChannel.SettingsGet)).resolves.toEqual(DEFAULT_SETTINGS);
  await expect(invoke(IpcChannel.SettingsSet, { language: 'de' })).rejects.toThrow('settings.json');
  expect(() => writeSettings(DEFAULT_SETTINGS)).toThrow('settings.json');
  expect(stored()).toBe(invalid);
});

it('rejects every credential change before modifying secure storage when settings cannot be read', async () => {
  const invalid = '{';
  fs.writeFileSync(settingsPath(), invalid);
  const credentials = ['github-token.bin', 'openai-api-key.bin', 'gemini-api-key.bin'];
  for (const name of credentials) fs.writeFileSync(path.join(state.userData, name), name);
  await expect(invoke(IpcChannel.SettingsSet, { githubHost: 'example.test', openAiBaseUrl: 'https://example.test' })).rejects.toThrow('settings.json');
  for (const channel of [IpcChannel.SettingsSetGeminiApiKey, IpcChannel.SettingsSetOpenAiApiKey]) {
    await expect(invoke(channel, 'replacement')).rejects.toThrow('settings.json');
  }
  for (const channel of [IpcChannel.SettingsClearGeminiApiKey, IpcChannel.SettingsClearOpenAiApiKey]) {
    await expect(invoke(channel)).rejects.toThrow('settings.json');
  }
  for (const name of credentials) expect(fs.readFileSync(path.join(state.userData, name), 'utf8')).toBe(name);
  expect(logout).not.toHaveBeenCalled();
  expect(stored()).toBe(invalid);
});

it('preserves invalid UTF-8 bytes and resumes saving once the file is repaired', async () => {
  const invalid = Buffer.concat([Buffer.from('{"defaultBranch":"'), Buffer.from([0xff]), Buffer.from('"}')]);
  fs.writeFileSync(settingsPath(), invalid);
  await expect(invoke(IpcChannel.SettingsGet)).resolves.toEqual(DEFAULT_SETTINGS);
  await expect(invoke(IpcChannel.SettingsSet, { language: 'de' })).rejects.toThrow('settings.json');
  expect(fs.readFileSync(settingsPath())).toEqual(invalid);
  fs.writeFileSync(settingsPath(), JSON.stringify({ defaultBranch: 'recovered' }));
  await invoke(IpcChannel.SettingsSet, { language: 'de' });
  expect(JSON.parse(stored())).toMatchObject({ language: 'de', defaultBranch: 'recovered' });
});

it('retries a transient read failure using the original settings as the merge base', async () => {
  const original = JSON.stringify({ language: 'en', defaultBranch: 'release' });
  fs.writeFileSync(settingsPath(), original);
  vi.mocked(fs.readFileSync).mockImplementationOnce(() => {
    throw Object.assign(new Error('temporary read error'), { code: 'EIO' });
  });
  await expect(invoke(IpcChannel.SettingsSet, { language: 'de' })).rejects.toThrow('settings.json');
  expect(stored()).toBe(original);
  await expect(invoke(IpcChannel.SettingsSet, { language: 'de' })).resolves.toMatchObject({ language: 'de', defaultBranch: 'release' });
  expect(JSON.parse(stored())).toMatchObject({ language: 'de', defaultBranch: 'release' });
});

it('uses defaults for a missing file and creates it on the first change', async () => {
  await expect(invoke(IpcChannel.SettingsGet)).resolves.toEqual(DEFAULT_SETTINGS);
  expect(fs.existsSync(settingsPath())).toBe(false);
  await invoke(IpcChannel.SettingsSet, { defaultBranch: 'trunk' });
  expect(JSON.parse(stored())).toEqual({ ...DEFAULT_SETTINGS, defaultBranch: 'trunk' });
});

it('uses the system language for a fresh profile and preserves an explicit choice on subsequent reads and writes', async () => {
  state.preferred = ['de-CH'];
  await expect(invoke(IpcChannel.SettingsGet)).resolves.toMatchObject({ language: 'de' });
  expect(readNativeLanguage()).toBe('de');
  expect(readSettings().language).toBe('de');
  expect(fs.existsSync(settingsPath())).toBe(false);
  await invoke(IpcChannel.SettingsSet, { language: 'en' });
  state.preferred = ['de-DE'];
  await expect(invoke(IpcChannel.SettingsGet)).resolves.toMatchObject({ language: 'en' });
  await invoke(IpcChannel.SettingsSet, { defaultBranch: 'trunk' });
  expect(JSON.parse(stored())).toMatchObject({ language: 'en', defaultBranch: 'trunk' });
  expect(readNativeLanguage()).toBe('en');
});

it('uses the system locale when the preference list is empty, including during legacy migration', async () => {
  state.preferred = [];
  fs.writeFileSync(settingsPath(), JSON.stringify({ geminiApiKey: 'legacy' }));
  await expect(invoke(IpcChannel.SettingsGet)).resolves.toMatchObject({ language: 'de', hasGeminiApiKey: true });
  expect(JSON.parse(stored())).toMatchObject({ language: 'de', hasGeminiApiKey: true });
});

it('retains the original legacy Gemini key across ordinary saves until migration succeeds', async () => {
  fs.writeFileSync(settingsPath(), JSON.stringify({ geminiApiKey: 'legacy' }));
  state.keyringAvailable = false;
  const settings = await invoke(IpcChannel.SettingsSet, { language: 'de', geminiApiKey: 'injected' });
  expect(settings).not.toHaveProperty('geminiApiKey');
  expect(JSON.parse(stored())).toMatchObject({ geminiApiKey: 'legacy', language: 'de' });
  state.keyringAvailable = true;
  await expect(invoke(IpcChannel.SettingsGet)).resolves.toMatchObject({ hasGeminiApiKey: true });
  expect(JSON.parse(stored())).not.toHaveProperty('geminiApiKey');
  expect(fs.readFileSync(path.join(state.userData, 'gemini-api-key.bin'), 'utf8')).toBe('legacy');
});

it('removes a pending legacy Gemini key when explicitly cleared with an unavailable keyring', async () => {
  fs.writeFileSync(settingsPath(), JSON.stringify({ geminiApiKey: 'legacy' }));
  state.keyringAvailable = false;
  await expect(invoke(IpcChannel.SettingsClearGeminiApiKey)).resolves.toMatchObject({ hasGeminiApiKey: false });
  expect(JSON.parse(stored())).not.toHaveProperty('geminiApiKey');
});
