import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import {
  normalizeRepositoryRelativePath,
  resolveExistingRepositoryPathWithoutSymlinks,
  resolveRepositoryPathForCreateWithoutSymlinks,
} from './RepositoryPathSafety';
import { decodeRepositoryFile, detectRepositoryFileEncoding, encodeRepositoryFile, type RepositoryTextEncoding } from './RepositoryFileEncoding';
import { repositoryImageMimeType } from '../../src/shared/repositoryImageTypes';
import { parseGitLfsPointer } from '../../src/shared/ipc/gitLfs';
import { localLfsObject } from './GitLfsObjects';
import { createHash } from 'node:crypto';
import type { CommitEditGit } from './CommitEditGit';

export type RepositoryFileSource = 'unstaged' | 'staged' | 'commit';

export type RepositoryFileDataUrl = {
  dataUrl: string;
  mimeType: string;
  bytes: number;
};

const MAX_MARKDOWN_PREVIEW_FILE_BYTES = 2 * 1024 * 1024;
const MAX_MARKDOWN_PREVIEW_ASSET_BYTES = 10 * 1024 * 1024;
const COMMIT_HASH_RE = /^[0-9a-f]{7,64}$/i;

const writeRepositoryFileAtomically = (targetPath: string, contents: Buffer, mode: number, beforePublish?: () => void): void => {
  const temporaryPath = path.join(path.dirname(targetPath), `.${path.basename(targetPath)}.ogc-write-${process.pid}-${randomUUID()}.tmp`);
  let descriptor: number | null = null;
  try {
    descriptor = fs.openSync(temporaryPath, 'wx', mode);
    fs.writeFileSync(descriptor, contents);
    fs.fsyncSync(descriptor);
    fs.closeSync(descriptor);
    descriptor = null;
    beforePublish?.();
    fs.renameSync(temporaryPath, targetPath);
  } finally {
    if (descriptor !== null) {
      try {
        fs.closeSync(descriptor);
      } catch {
        // Preserve the original write error.
      }
    }
    try {
      fs.rmSync(temporaryPath, { force: true });
    } catch {
      // A successful rename has already published the replacement.
    }
  }
};

export class RepositoryFiles {
  constructor(
    private readonly getRepoPath: () => string,
    private readonly readGitFileBuffer: (repoPath: string, revisionSpec: string, maxBytes: number) => Promise<Buffer>,
    private readonly gitReader?: Pick<CommitEditGit, 'run'>,
  ) {}

  private async resolveLfsBuffer(repoPath: string, buffer: Buffer, maxBytes: number): Promise<Buffer> {
    const pointer = buffer.length <= 1024 ? parseGitLfsPointer(buffer.toString()) : null;
    if (!pointer || !this.gitReader) return buffer;
    if (pointer.size > maxBytes) throw new NativeMessageError('backend.repositoryFiles.gitLFSContentExceedsPreviewSizeLimit');
    const location = await localLfsObject(repoPath, pointer, this.gitReader);
    if (!location) throw new NativeMessageError('backend.repositoryFiles.selectedGitLFSAssetNotAvailableLocally');
    const contents = fs.readFileSync(location);
    if (createHash('sha256').update(contents).digest('hex') !== pointer.oid)
      throw new NativeMessageError('backend.repositoryFiles.selectedGitLFSAssetFailedIntegrityCheck');
    return contents;
  }

  async readRepoFile(relativePath: string): Promise<string> {
    return this.readRepoFileAtPath(this.getRepoPath(), relativePath);
  }

  async readRepoFileAtPath(repoPath: string, relativePath: string): Promise<string> {
    const resolvedPath = resolveExistingRepositoryPathWithoutSymlinks(repoPath, relativePath);

    const stat = fs.statSync(resolvedPath);
    if (!stat.isFile()) {
      throw new NativeMessageError('backend.repositoryFiles.targetPathNotFile');
    }
    if (stat.size > 2 * 1024 * 1024) {
      throw new NativeMessageError('backend.repositoryFiles.fileTooLargeInlineConflictEditing2MB');
    }

    // Decode with the file's detected encoding (not a hard-coded UTF-8) so that
    // UTF-16/Latin-1/BOM content is not corrupted, and binary files are refused.
    return decodeRepositoryFile(fs.readFileSync(resolvedPath)).text;
  }

  async readRepositoryFileTextAtSource(source: RepositoryFileSource, relativePath: string, commitHash?: string): Promise<string> {
    return this.readRepositoryFileTextAtSourceAndPath(this.getRepoPath(), source, relativePath, commitHash);
  }

  async readRepositoryFileTextAtSourceAndPath(repoPath: string, source: RepositoryFileSource, relativePath: string, commitHash?: string): Promise<string> {
    const normalizedRelativePath = this.normalizeRepoRelativePath(relativePath);
    if (source === 'unstaged') {
      return decodeRepositoryFile(
        await this.resolveLfsBuffer(
          repoPath,
          this.readWorkingTreeFileBuffer(repoPath, normalizedRelativePath, MAX_MARKDOWN_PREVIEW_FILE_BYTES),
          MAX_MARKDOWN_PREVIEW_FILE_BYTES,
        ),
      ).text;
    }

    const revisionSpec = this.buildRevisionFileSpec(source, normalizedRelativePath, commitHash);
    return decodeRepositoryFile(
      await this.resolveLfsBuffer(
        repoPath,
        await this.readGitFileBuffer(repoPath, revisionSpec, MAX_MARKDOWN_PREVIEW_FILE_BYTES),
        MAX_MARKDOWN_PREVIEW_FILE_BYTES,
      ),
    ).text;
  }

  async readRepositoryImageDataUrlAtSource(source: RepositoryFileSource, relativePath: string, commitHash?: string): Promise<RepositoryFileDataUrl> {
    return this.readRepositoryImageDataUrlAtSourceAndPath(this.getRepoPath(), source, relativePath, commitHash);
  }

  async readRepositoryImageDataUrlAtSourceAndPath(
    repoPath: string,
    source: RepositoryFileSource,
    relativePath: string,
    commitHash?: string,
  ): Promise<RepositoryFileDataUrl> {
    const normalizedRelativePath = this.normalizeRepoRelativePath(relativePath);
    const mimeType = this.getImageMimeType(normalizedRelativePath);
    const buffer =
      source === 'unstaged'
        ? this.readWorkingTreeFileBuffer(repoPath, normalizedRelativePath, MAX_MARKDOWN_PREVIEW_ASSET_BYTES)
        : await this.readGitFileBuffer(repoPath, this.buildRevisionFileSpec(source, normalizedRelativePath, commitHash), MAX_MARKDOWN_PREVIEW_ASSET_BYTES);

    const content = await this.resolveLfsBuffer(repoPath, buffer, MAX_MARKDOWN_PREVIEW_ASSET_BYTES);
    return {
      dataUrl: `data:${mimeType};base64,${content.toString('base64')}`,
      mimeType,
      bytes: content.length,
    };
  }

  async writeRepoFile(relativePath: string, content: string): Promise<void> {
    return this.writeRepoFileAtPath(this.getRepoPath(), relativePath, content);
  }

  async writeRepoFileAtPath(
    repoPath: string,
    relativePath: string,
    content: string,
    targetEncoding?: RepositoryTextEncoding,
    beforePublish?: () => void,
  ): Promise<void> {
    const textValue = typeof content === 'string' ? content : String(content ?? '');

    // Most callers (conflict resolution, Markdown edits) overwrite a file that
    // is already tracked, but adding a license or NOTICE to a project that has
    // none yet writes a brand-new file. Fall back to create-path resolution
    // only when the target itself is missing; any other failure (symlink
    // traversal, escaping the repository, ...) must still surface as-is.
    let resolvedPath: string;
    try {
      resolvedPath = resolveExistingRepositoryPathWithoutSymlinks(repoPath, relativePath);
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error;

      const createPath = resolveRepositoryPathForCreateWithoutSymlinks(repoPath, relativePath);
      const parentDirectory = path.dirname(createPath);
      if (!fs.existsSync(parentDirectory) || !fs.statSync(parentDirectory).isDirectory()) {
        throw new NativeMessageError('backend.repositoryFiles.targetFolderDoesNotExist');
      }
      writeRepositoryFileAtomically(createPath, encodeRepositoryFile(textValue, targetEncoding ?? 'utf8'), 0o644, beforePublish);
      return;
    }

    const stat = fs.statSync(resolvedPath);
    if (!stat.isFile()) {
      throw new NativeMessageError('backend.repositoryFiles.targetPathNotFile');
    }

    // Preserve the file's original byte encoding. Re-detecting from the current
    // on-disk bytes means an unchanged conflict resolution is written back
    // identically instead of being silently converted to UTF-8. Binary files
    // are refused rather than corrupted.
    const detectedEncoding = detectRepositoryFileEncoding(fs.readFileSync(resolvedPath));
    if (detectedEncoding === 'binary') {
      throw new NativeMessageError('backend.repositoryFileEncoding.fileAppearsBinaryAndCannotEditedAsText');
    }
    const encoding = targetEncoding ?? detectedEncoding;

    writeRepositoryFileAtomically(resolvedPath, encodeRepositoryFile(textValue, encoding), stat.mode & 0o777, beforePublish);
  }

  async deleteRepoFileAtPath(repoPath: string, relativePath: string): Promise<void> {
    const resolvedPath = resolveExistingRepositoryPathWithoutSymlinks(repoPath, relativePath);
    const stat = fs.statSync(resolvedPath);
    if (!stat.isFile()) {
      throw new NativeMessageError('backend.repositoryFiles.targetPathNotFile');
    }
    fs.unlinkSync(resolvedPath);
  }

  private normalizeRepoRelativePath(relativePath: string): string {
    return normalizeRepositoryRelativePath(relativePath);
  }

  private getImageMimeType(relativePath: string): string {
    const mimeType = repositoryImageMimeType(relativePath);
    if (!mimeType) {
      throw new NativeMessageError('backend.repositoryFiles.onlyImageAssetsCanLoadedMarkdownPreview');
    }
    return mimeType;
  }

  private buildRevisionFileSpec(source: RepositoryFileSource, relativePath: string, commitHash?: string): string {
    if (source === 'staged') {
      return `:${relativePath}`;
    }

    if (source === 'commit') {
      const normalizedHash = String(commitHash || '').trim();
      if (!COMMIT_HASH_RE.test(normalizedHash)) {
        throw new NativeMessageError('backend.history.invalidCommitHash');
      }
      return `${normalizedHash}:${relativePath}`;
    }

    throw new NativeMessageError('backend.repositoryFiles.workingTreeFilesNotAddressedByGitRevision');
  }

  private readWorkingTreeFileBuffer(repoPath: string, relativePath: string, maxBytes: number): Buffer {
    const normalizedRelativePath = this.normalizeRepoRelativePath(relativePath);
    const resolvedPath = resolveExistingRepositoryPathWithoutSymlinks(repoPath, normalizedRelativePath);

    const stat = fs.statSync(resolvedPath);
    if (!stat.isFile()) {
      throw new NativeMessageError('backend.repositoryFiles.targetPathNotFile');
    }
    if (stat.size > maxBytes) {
      throw new NativeMessageError('backend.repositoryFiles.fileTooLargeMarkdownPreview');
    }

    return fs.readFileSync(resolvedPath);
  }
}
