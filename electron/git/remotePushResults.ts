import { nativeMessage } from '../main-process/nativeMessage';
import { isWorkflowPermissionDiagnostic } from '../../src/shared/git/gitDiagnostic';
import type { GitPushBatchDto, GitPushTargetDto, GitPushTargetResultDto, GitPushTargetStatus } from '../../src/types/remoteTransfers';
import type { GitProcessResult } from './GitProcessTypes';
import { redactGitSensitiveText } from './GitErrorFormatter';
import { gitProcessDiagnostic } from './GitProcessFailure';

export type PublishedRef = { sourceOid: string; destinationRef: string };

// --progress has already reached the live reporter. Keep rejection details out
// of the same size budget as the progress counters and verbose cURL headers.
function pushFailureOutput(stderr: string): string {
  const lines: string[] = [];
  let httpError = '';
  for (const line of stderr.split(/[\r\n]+/)) {
    const trace = /^(?:\d{2}:\d{2}:\d{2}(?:\.\d+)?\s+)?http\.c:\d+\s+(?:=>|<=|==)\s+(.*)/.exec(line);
    if (trace) {
      // An initial 401 challenge can be followed by a successful authenticated request.
      const status = /^Recv header: HTTP\/[\d.]+\s+(\d{3}\b.*)/i.exec(trace[1]);
      if (status) httpError = /^[45]/.test(status[1]) ? `HTTP ${status[1]}` : '';
      continue;
    }
    const progress = line.replace(/^remote:\s*/, '');
    if (/^(?:(?:Counting|Compressing|Writing|Receiving|Uploading LFS) objects|Resolving deltas):\s*\d+%\s*\(\d+\/\d+\)/.test(progress)) continue;
    if (/^(?:Enumerating objects: \d+|Delta compression using up to \d+ threads?|Total \d+ \(delta \d+\))/.test(progress)) continue;
    lines.push(line);
  }
  return [httpError, ...lines].join('\n').trim();
}

export function parseAdvertisedRefs(output: string): Map<string, string> {
  const refs = new Map<string, string>();
  for (const line of output.split(/\r?\n/)) {
    const [oid, ref] = line.split('\t');
    if (/^[a-f0-9]{40,64}$/i.test(oid ?? '') && ref?.startsWith('refs/')) refs.set(ref, oid);
  }
  return refs;
}

export function pushResult(target: GitPushTargetDto, result: GitProcessResult): GitPushTargetResultDto {
  const statuses: GitPushTargetStatus[] = [];
  const messages: string[] = [];
  const refResults: NonNullable<GitPushTargetResultDto['refResults']> = [];
  for (const line of result.stdout.split(/\r?\n/)) {
    const parts = line.split('\t');
    if (parts.length < 3 || ![' ', '=', '*', '+', '-', '!'].includes(parts[0])) continue;
    const status = parts[0] === '=' ? 'up-to-date' : parts[0] === '!' ? 'rejected' : 'success';
    const [sourceOid, ...destination] = parts[1].split(':');
    const destinationRef = destination.join(':');
    statuses.push(status);
    messages.push(`${destinationRef}: ${parts[2]}`);
    refResults.push({ destinationRef, sourceOid, status, message: redactGitSensitiveText(parts[2]) });
  }
  const rejected = statuses.includes('rejected');
  const published = statuses.some((status) => status === 'success');
  const status: GitPushTargetStatus =
    rejected && published
      ? 'unknown'
      : rejected
        ? 'rejected'
        : result.exitCode !== 0
          ? 'unknown'
          : published
            ? 'success'
            : statuses.length
              ? 'up-to-date'
              : 'unknown';
  const stderr = result.exitCode === 0 ? result.stderr.trim() : pushFailureOutput(result.stderr);
  const message =
    messages.join('\n') ||
    stderr ||
    (result.exitCode === 0
      ? nativeMessage('output.remotePushResults.gitCompletedWithoutRefStatusRecordsVerifyEndpoint')
      : nativeMessage('output.remotePushResults.gitCouldNotConfirmPublication'));
  // With --porcelain GitHub's rejection reason is on stdout. Keep it in the
  // ref results so the details show it once, alongside the affected branch.
  const workflowDenied = refResults.some((ref) => ref.status === 'rejected' && isWorkflowPermissionDiagnostic(ref.message));
  // A grouped push can report several endpoints in the same process output.
  const gitError =
    !target.grouped && result.exitCode !== 0 ? gitProcessDiagnostic(stderr, result.exitCode, workflowDenied ? 'workflow-permission' : undefined) : undefined;
  return {
    ...target,
    status,
    message: redactGitSensitiveText(message).slice(0, 16_384),
    refResults,
    ...(gitError && { gitError: { ...gitError, output: gitError.output.slice(-16_384) } }),
  };
}

export function batchState(targets: GitPushTargetResultDto[], cancelled: boolean): GitPushBatchDto['state'] {
  if (cancelled) return 'cancelled';
  const successful = targets.filter((target) => target.status === 'success' || target.status === 'up-to-date').length;
  const completedRefs = successful > 0 || targets.some((target) => target.refResults?.some((ref) => ref.status === 'success' || ref.status === 'up-to-date'));
  return successful === targets.length ? 'success' : completedRefs ? 'partial' : 'failed';
}
