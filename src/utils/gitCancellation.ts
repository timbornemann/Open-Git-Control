import { commonCatalogs } from '@/shared/localization/commonCatalogs';
import { nativeCatalogs } from '@/shared/localization/nativeCatalogs';
import { isGitDiagnostic } from '@/shared/git/gitDiagnostic';

// IPC also carries rendered error strings. Match complete messages, including those from an earlier language selection.
const cancellationMessages = new Set(
  Object.values(nativeCatalogs).flatMap(({ backend, output }) => [
    backend.gitScheduler.gitOperationAborted,
    backend.gitSpawnOperations.gitCloneAborted,
    backend.remoteTransfer.transferCancelledBeforeEndpointStarted,
    output.gitChunkStream.gitReadAborted,
    output.gitObjectBatch.gitObjectInspectionAborted,
    output.gitSpawnOperations.gitCommandAborted,
    output.gitSpawnOperations.gitDiffPreviewAborted,
    output.gitSpawnOperations.gitFileReadAborted,
    output.gitSpawnOperations.gitStreamAborted,
  ]),
);
for (const { rendererErrors } of Object.values(commonCatalogs)) cancellationMessages.add(rendererErrors.readCancelled);

/** Match cancellation diagnostics, never words inside branch names or paths. */
export function isGitCancellation(error: unknown): boolean {
  if (isGitDiagnostic(error)) return error.kind === 'cancelled';
  if (error && typeof error === 'object' && 'name' in error && error.name === 'AbortError') return true;
  const message = typeof error === 'string' ? error : error instanceof Error ? error.message : '';
  const diagnostic = message.trim().replace(/^(?:Error|AbortError):\s*/i, '');
  if (cancellationMessages.has(diagnostic)) return true;
  return /^(?:(?:Git\s+)?(?:operation|command|read|file read|diff preview|stream|clone)|The read|This operation|Transfer)(?: was)? (?:aborted|cancelled|canceled)(?: before this endpoint started)?[.!]?$/i.test(
    diagnostic,
  );
}
