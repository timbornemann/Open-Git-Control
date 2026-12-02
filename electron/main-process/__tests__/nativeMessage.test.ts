import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { expect, it, vi } from 'vitest';
import { nativeMessage } from '../nativeMessage';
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
