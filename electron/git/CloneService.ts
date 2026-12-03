import { nativeMessage, nativeErrorMessage } from '../main-process/nativeMessage';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import * as fs from 'fs';
import * as path from 'path';
import type { GitRunner } from './GitRunner';
import type { GitCloneProgressResult, GitTransferOptions } from './GitProcessTypes';
import { assertSafeGitRemoteTransport } from './GitRemoteTransportSafety';
import { getGitDiagnostic, redactGitSensitiveText } from './GitProcessFailure';

export type CloneRepositoryResult = GitCloneProgressResult & {
  repoPath: string;
};

export class CloneService {
  constructor(private readonly gitRunner: Pick<GitRunner, 'cloneWithProgress'>) {}

  private normalizeCloneSource(value: string): string {
    const source = String(value || '').trim();
    if (!source || source.length > 2_000 || /[\0\r\n]/.test(source)) {
      throw new NativeMessageError('backend.clone.cloneSourceInvalid');
    }
    assertSafeGitRemoteTransport(source, nativeMessage('output.clone.gitRemoteHelperCloneSourcesNotAllowed'));
    return source;
  }

  sanitizeCloneTargetName(value: string): string {
    const normalized = String(value || '')
      .trim()
      .replace(/[\\/]+/g, '-')
      .replace(/[:*?"<>|]/g, '-')
      .replace(/\s+/g, ' ')
      .replace(/\.+$/, '');
    return normalized || 'repo';
  }

  deriveCloneRepoName(cloneSource: string): string {
    const normalizedSource = String(cloneSource || '')
      .trim()
      .replace(/[\\]+/g, '/')
      .replace(/\/+$/, '');
    const withoutGitSuffix = normalizedSource.replace(/\.git$/i, '');
    const lastSegment = withoutGitSuffix.split('/').pop() || 'repo';
    return this.sanitizeCloneTargetName(lastSegment);
  }

  resolveCloneTargetPath(cloneSource: string, targetDir: string, targetName?: string): string {
    const rawTargetDir = String(targetDir || '').trim();
    if (!rawTargetDir) {
      throw new NativeMessageError('backend.clone.cloneTargetDirectoryRequired');
    }

    const resolvedTargetDir = path.resolve(rawTargetDir);
    let targetDirStats: fs.Stats;
    try {
      targetDirStats = fs.statSync(resolvedTargetDir);
    } catch {
      throw new NativeMessageError('backend.clone.cloneTargetDirectoryDoesNotExistResolvedTargetDir', { resolvedTargetDir });
    }
    if (!targetDirStats.isDirectory()) {
      throw new NativeMessageError('backend.clone.cloneTargetNotDirectoryResolvedTargetDir', { resolvedTargetDir });
    }

    const repoName = targetName ? this.sanitizeCloneTargetName(targetName) : this.deriveCloneRepoName(cloneSource);
    const repoPath = path.resolve(resolvedTargetDir, repoName);
    const relative = path.relative(resolvedTargetDir, repoPath);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new NativeMessageError('backend.clone.cloneTargetNameResolvesOutsideSelectedDirectory');
    }
    return repoPath;
  }

  cloneRepo(
    cloneUrl: string,
    targetDir: string,
    onProgress: (line: string) => void,
    targetName?: string,
    options: GitTransferOptions = {},
  ): Promise<CloneRepositoryResult> {
    return new Promise((resolve) => {
      let repoPath = '';
      let normalizedCloneUrl = '';
      try {
        normalizedCloneUrl = this.normalizeCloneSource(cloneUrl);
        repoPath = this.resolveCloneTargetPath(normalizedCloneUrl, targetDir, targetName);
      } catch (error: any) {
        resolve({
          success: false,
          repoPath: targetDir ? path.resolve(String(targetDir)) : '',
          error: (error instanceof Error ? nativeErrorMessage(error) : error?.message) || nativeMessage('backend.clone.invalidCloneTarget'),
        });
        return;
      }

      if (fs.existsSync(repoPath)) {
        resolve({
          success: false,
          repoPath,
          error: nativeMessage('backend.clone.destinationPathAlreadyExistsRepoPath', { repoPath }),
        });
        return;
      }

      void this.gitRunner
        .cloneWithProgress(normalizedCloneUrl, repoPath, onProgress, options)
        .then((result) => {
          resolve({ ...result, repoPath });
        })
        .catch((error: unknown) =>
          resolve({
            success: false,
            repoPath,
            error: redactGitSensitiveText(error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.clone.cloneFailed')),
            gitError: getGitDiagnostic(error),
          }),
        );
    });
  }
}
