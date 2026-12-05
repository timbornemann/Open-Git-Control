import type { IpcResult } from '../../types/ipc';

export type WorkingTreeWatchRequest = { repoPath: string; subscriptionId: string; enabled: boolean };
export type WorkingTreeChangeHint = { rescan?: boolean; refsChanged?: boolean };
export type WorkingTreeChange = WorkingTreeChangeHint & { repoPath: string };
export interface WorkingTreeWatchApi {
  watchWorkingTree(request: WorkingTreeWatchRequest): Promise<IpcResult<{ recursive: boolean }>>;
  onWorkingTreeChanged(callback: (change: WorkingTreeChange) => void): () => void;
}
