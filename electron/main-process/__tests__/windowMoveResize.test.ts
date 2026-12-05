import { EventEmitter } from 'node:events';
import { setImmediate as nextTurn } from 'node:timers/promises';
import type { BrowserWindow } from 'electron';
import { describe, expect, it, vi } from 'vitest';
import { deferReadsDuringWindowMoveResize, waitForWindowMoveResize } from '../windowMoveResize';

const enter = 0x0231;
const exit = 0x0232;

function fixture(platform: NodeJS.Platform) {
  const messages = new Map<number, () => void>();
  const window = Object.assign(new EventEmitter(), { hookWindowMessage: (id: number, listener: () => void) => messages.set(id, listener) });
  const release = vi.fn();
  const defer = vi.fn(() => release);
  deferReadsDuringWindowMoveResize(window as unknown as BrowserWindow, defer, platform);
  return { messages, window, defer, release };
}

describe('native move and resize', () => {
  it('defers once per native gesture and resumes after Windows releases the frame', async () => {
    const { messages, defer, release, window } = fixture('win32');
    expect([...messages.keys()]).toEqual([enter, exit]);
    messages.get(exit)!();
    expect(release).not.toHaveBeenCalled();
    messages.get(enter)!();
    messages.get(enter)!();
    window.emit('move');
    window.emit('resize');
    expect(defer).toHaveBeenCalledTimes(1);
    expect(release).not.toHaveBeenCalled();
    messages.get(exit)!();
    messages.get(exit)!();
    expect(release).not.toHaveBeenCalled();
    await nextTurn();
    expect(release).toHaveBeenCalledTimes(1);
    messages.get(enter)!();
    expect(defer).toHaveBeenCalledTimes(2);
    window.emit('closed');
    await nextTurn();
    expect(release).toHaveBeenCalledTimes(2);
  });

  it('resumes waiting storage probes once the last window exits or closes', async () => {
    const first = fixture('win32');
    const second = fixture('win32');
    await waitForWindowMoveResize();
    first.messages.get(enter)!();
    const probe = vi.fn();
    const waiting = waitForWindowMoveResize().then(probe);
    first.messages.get(exit)!();
    second.messages.get(enter)!();
    await nextTurn();
    expect(probe).not.toHaveBeenCalled();
    second.window.emit('closed');
    await waiting;
    expect(probe).toHaveBeenCalledTimes(1);
    await waitForWindowMoveResize();
  });

  it.each(['darwin', 'linux'] as const)('leaves native messages and reads alone on %s', (platform) => {
    const { messages, window, defer, release } = fixture(platform);
    expect(messages.size).toBe(0);
    window.emit('resize');
    window.emit('closed');
    expect(defer).not.toHaveBeenCalled();
    expect(release).not.toHaveBeenCalled();
  });
});
