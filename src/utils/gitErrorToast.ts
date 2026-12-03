import type { ToastMessage } from '@/types/git';
import type { IpcErrorResult } from '@/types/ipc';

export function gitErrorToast({ error, gitError }: Partial<Pick<IpcErrorResult, 'error' | 'gitError'>>, fallback = ''): ToastMessage {
  return { msg: error || fallback, isError: true, ...(gitError && { gitError }) };
}
