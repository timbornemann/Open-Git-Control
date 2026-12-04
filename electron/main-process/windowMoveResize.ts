import type { BrowserWindow } from 'electron';

const WM_ENTERSIZEMOVE = 0x0231;
const WM_EXITSIZEMOVE = 0x0232;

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
    release ??= deferReads();
  });
  win.hookWindowMessage(WM_EXITSIZEMOVE, resumeReads);
  win.once('closed', resumeReads);
}
