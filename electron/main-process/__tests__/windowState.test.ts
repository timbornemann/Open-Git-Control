import { EventEmitter } from 'events';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BrowserWindow } from 'electron';

const { appGetPathMock, getAllDisplaysMock } = vi.hoisted(() => ({
  appGetPathMock: vi.fn(),
  getAllDisplaysMock: vi.fn(),
}));

vi.mock('electron', () => ({
  app: {
    getPath: appGetPathMock,
  },
  screen: {
    getAllDisplays: getAllDisplaysMock,
  },
}));

import {
  DEFAULT_MAIN_WINDOW_BOUNDS,
  flushMainWindowState,
  installMainWindowStatePersistence,
  readMainWindowState,
  sanitizeMainWindowBounds,
  writeMainWindowState,
} from '../windowState';

class FakeBrowserWindow extends EventEmitter {
  destroyed = false;
  maximized = false;
  bounds = { x: 30, y: 40, width: 1280, height: 900 };
  normalBounds = { x: 50, y: 60, width: 1440, height: 960 };

  isDestroyed() {
    return this.destroyed;
  }

  isMaximized() {
    return this.maximized;
  }

  getBounds() {
    return this.bounds;
  }

  getNormalBounds() {
    return this.normalBounds;
  }
}

const testRoot = fs.realpathSync.native(os.tmpdir());
let testDirectory: string;
let statePath: string;

describe('main window state persistence', () => {
  beforeEach(() => {
    testDirectory = fs.mkdtempSync(path.join(testRoot, 'ogc-window-state-'));
    statePath = path.join(testDirectory, 'window-state-v1.json');
    getAllDisplaysMock.mockReturnValue([{ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }]);
    appGetPathMock.mockReturnValue(os.tmpdir());
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    await flushMainWindowState();
    if (path.dirname(path.resolve(testDirectory)) !== testRoot || !path.basename(testDirectory).startsWith('ogc-window-state-'))
      throw new Error('Invalid fixture path');
    fs.rmSync(testDirectory, { recursive: true, force: true });
  });

  it('sanitizes saved bounds and keeps visible window positions', () => {
    expect(sanitizeMainWindowBounds({ x: 10, y: 20, width: 500, height: 400 }, [{ x: 0, y: 0, width: 1920, height: 1080 }])).toEqual({
      x: 10,
      y: 20,
      width: 900,
      height: 640,
    });
  });

  it('drops offscreen positions while preserving the saved size', () => {
    expect(sanitizeMainWindowBounds({ x: 9000, y: 9000, width: 1400, height: 900 }, [{ x: 0, y: 0, width: 1920, height: 1080 }])).toEqual({
      width: 1400,
      height: 900,
    });
  });

  it('falls back to default bounds when the state file is missing or malformed', () => {
    expect(readMainWindowState(statePath)).toEqual({
      bounds: DEFAULT_MAIN_WINDOW_BOUNDS,
      isMaximized: false,
    });

    fs.writeFileSync(statePath, '{"bounds":false}', 'utf8');
    expect(readMainWindowState(statePath)).toEqual({
      bounds: DEFAULT_MAIN_WINDOW_BOUNDS,
      isMaximized: false,
    });
  });

  it('writes and reads window bounds with maximized state', async () => {
    await writeMainWindowState(
      {
        bounds: { x: 100, y: 120, width: 1500, height: 1000 },
        isMaximized: true,
      },
      statePath,
    );

    expect(readMainWindowState(statePath)).toEqual({
      bounds: { x: 100, y: 120, width: 1500, height: 1000 },
      isMaximized: true,
    });
  });

  it('reuses one timer and reads the geometry only once after a burst of move and resize events', async () => {
    vi.useFakeTimers();
    const win = new FakeBrowserWindow();
    const timer = vi.spyOn(globalThis, 'setTimeout');
    const bounds = vi.spyOn(win, 'getBounds');
    const maximized = vi.spyOn(win, 'isMaximized');

    installMainWindowStatePersistence(win as unknown as BrowserWindow, statePath);
    for (let i = 0; i < 120; i++) {
      win.emit('move');
      win.emit('resize');
      vi.advanceTimersByTime(8);
    }
    win.bounds = { x: 70, y: 80, width: 1320, height: 880 };
    expect(timer).toHaveBeenCalledTimes(1);
    expect(bounds).not.toHaveBeenCalled();
    expect(getAllDisplaysMock).not.toHaveBeenCalled();
    expect(fs.existsSync(statePath)).toBe(false);

    vi.advanceTimersByTime(250);
    await flushMainWindowState();
    expect(bounds).toHaveBeenCalledTimes(1);
    expect(maximized).toHaveBeenCalledTimes(1);
    expect(getAllDisplaysMock).toHaveBeenCalledTimes(1);
    expect(readMainWindowState(statePath)).toEqual({
      bounds: { x: 70, y: 80, width: 1320, height: 880 },
      isMaximized: false,
    });
  });

  it('persists normal bounds when the window is maximized', async () => {
    const win = new FakeBrowserWindow();
    win.maximized = true;

    installMainWindowStatePersistence(win as unknown as BrowserWindow, statePath);
    win.emit('close');
    await flushMainWindowState();

    expect(readMainWindowState(statePath)).toEqual({
      bounds: { x: 50, y: 60, width: 1440, height: 960 },
      isMaximized: true,
    });
  });

  it('keeps the final close geometry across a slow save and an immediate reopen', async () => {
    const win = new FakeBrowserWindow();
    let writing!: () => void;
    let finish!: () => void;
    const started = new Promise<void>((resolve) => {
      writing = resolve;
    });
    const blocked = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const rename = fs.promises.rename.bind(fs.promises);
    vi.spyOn(fs.promises, 'rename').mockImplementationOnce(async (...args) => {
      writing();
      await blocked;
      return rename(...args);
    });

    installMainWindowStatePersistence(win as unknown as BrowserWindow, statePath);
    win.maximized = true;
    win.emit('maximize');
    await started;
    win.maximized = false;
    win.emit('unmaximize');
    win.bounds = { x: 90, y: 100, width: 1234, height: 890 };
    win.emit('move');
    win.emit('close');
    const expected = { bounds: win.bounds, isMaximized: false };
    expect(readMainWindowState(statePath)).toEqual(expected);
    finish();
    await flushMainWindowState();
    expect(JSON.parse(fs.readFileSync(statePath, 'utf8'))).toEqual(expected);
    expect(fs.promises.rename).toHaveBeenCalledTimes(2);
  });

  it('can persist a later change after a write fails', async () => {
    const state = { bounds: { x: 70, y: 80, width: 1320, height: 880 }, isMaximized: false };
    vi.spyOn(fs.promises, 'rename').mockRejectedValueOnce(new Error('File is busy'));
    await expect(writeMainWindowState(state, statePath)).rejects.toThrow('File is busy');
    const updated = { ...state, isMaximized: true };
    await writeMainWindowState(updated, statePath);
    expect(JSON.parse(fs.readFileSync(statePath, 'utf8'))).toEqual(updated);
  });
});
