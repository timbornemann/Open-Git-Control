import type { BrowserWindow } from 'electron';

const WM_ENTERSIZEMOVE = 0x0231;
const WM_EXITSIZEMOVE = 0x0232;
let activeGestures = 0;
const idleWaiters = new Set<() => void>();

/** Storage probes launch child processes from the same thread that moves the native frame. */
export async function waitForWindowMoveResize(): Promise<void> {
  while (activeGestures > 0) {
    await new Promise<void>((resolve) => {
      idleWaiters.add(resolve);
    });
  }
}

/** Windows enters one modal move/size loop for a title-bar or window-border drag. */
export function deferReadsDuringWindowMoveResize(win: BrowserWindow, deferReads: () => () => void, platform = process.platform): void {
  if (platform !== 'win32') return;
  let release: (() => void) | undefined;
  const resumeReads = () => {
    const resume = release;
    release = undefined;
    // Let Windows finish releasing the frame before starting queued Git processes.
    if (resume) setImmediate(resume);
  };
  win.hookWindowMessage(WM_ENTERSIZEMOVE, () => {
    if (release) return;
    const resumeGit = deferReads();
    activeGestures++;
    release = () => {
      if (--activeGestures === 0) {
        for (const resolve of idleWaiters) resolve();
        idleWaiters.clear();
      }
      resumeGit();
    };
  });
  win.hookWindowMessage(WM_EXITSIZEMOVE, resumeReads);
  win.once('closed', resumeReads);
}
