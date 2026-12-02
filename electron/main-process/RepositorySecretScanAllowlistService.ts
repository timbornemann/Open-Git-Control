import { nativeField } from '../nativeField';
import { nativeErrorMessage } from './nativeMessage';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { createHash, randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { getOpenGitControlAssetPath, ensureOpenGitControlReadme } from './openGitControlDirectory';
import { addFindingPathsToSecretScanAllowlistText } from '../../src/shared/secretScanAllowlist';
import { validateSecretScanAllowlist } from '../../src/shared/secretScanAllowlistValidation';
import {
  MAX_SECRET_SCAN_ALLOWLIST_BYTES,
  SECRET_SCAN_ALLOWLIST_FILE,
  SECRET_SCAN_ALLOWLIST_PATH,
  type RepositorySecretScanAllowlistDto,
} from '../../src/types/repositorySecretScanAllowlist';

/** Working-tree policy, deliberately independent of the real or a private Git index. */
export class RepositorySecretScanAllowlistService {
  read(repoPath: string): RepositorySecretScanAllowlistDto {
    const value = this.readForEditing(repoPath);
    if (value.validationError) throw new Error(value.validationError);
    return value;
  }

  readForEditing(repoPath: string): RepositorySecretScanAllowlistDto {
    const filePath = getOpenGitControlAssetPath(repoPath, SECRET_SCAN_ALLOWLIST_FILE, nativeField('secretScanAllowlist'));
    const canonicalRepo = fs.realpathSync(repoPath);
    let bytes: Buffer;
    try {
      const stats = fs.lstatSync(filePath);
      if (!stats.isFile() || stats.isSymbolicLink())
        throw new NativeMessageError('backend.repositorySecretScanAllowlist.secretScanAllowlistMustRegularRepositoryFile');
      if (stats.size > MAX_SECRET_SCAN_ALLOWLIST_BYTES) throw new NativeMessageError('backend.repositorySecretScanAllowlist.secretScanAllowlistExceeds256KiB');
      const descriptor = fs.openSync(filePath, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
      try {
        // A bounded read also covers a file growing after stat.
        bytes = Buffer.alloc(MAX_SECRET_SCAN_ALLOWLIST_BYTES + 1);
        let length = 0;
        while (length < bytes.length) {
          const count = fs.readSync(descriptor, bytes, length, bytes.length - length, length);
          if (!count) break;
          length += count;
        }
        if (length > MAX_SECRET_SCAN_ALLOWLIST_BYTES) throw new NativeMessageError('backend.repositorySecretScanAllowlist.secretScanAllowlistExceeds256KiB');
        bytes = bytes.subarray(0, length);
      } finally {
        fs.closeSync(descriptor);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      return { repoPath: canonicalRepo, relativePath: SECRET_SCAN_ALLOWLIST_PATH, exists: false, text: '', version: 'missing' };
    }
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new NativeMessageError('backend.repositorySecretScanAllowlist.secretScanAllowlistMustUseUTF8Encoding');
    }
    let validationError: string | undefined;
    try {
      validateSecretScanAllowlist(text);
    } catch (error) {
      validationError = nativeErrorMessage(error);
    }
    return {
      repoPath: canonicalRepo,
      relativePath: SECRET_SCAN_ALLOWLIST_PATH,
      exists: true,
      text,
      version: createHash('sha256').update(bytes).digest('hex'),
      ...(validationError ? { validationError } : {}),
    };
  }

  assertVersion(repoPath: string, expectedVersion: string): void {
    if (this.read(repoPath).version !== expectedVersion) throw new NativeMessageError('allowlist.changed');
  }

  save(repoPath: string, value: unknown, expectedVersion: unknown): RepositorySecretScanAllowlistDto {
    if (typeof value !== 'string' || typeof expectedVersion !== 'string')
      throw new NativeMessageError('backend.repositorySecretScanAllowlist.allowlistTextAndExpectedVersionRequired');
    const text = value.replace(/\r\n?/g, '\n');
    if (Buffer.byteLength(text, 'utf8') > MAX_SECRET_SCAN_ALLOWLIST_BYTES)
      throw new NativeMessageError('backend.repositorySecretScanAllowlist.secretScanAllowlistExceeds256KiB');
    validateSecretScanAllowlist(text);
    this.assertSaveVersion(repoPath, expectedVersion);
    const filePath = getOpenGitControlAssetPath(repoPath, SECRET_SCAN_ALLOWLIST_FILE, nativeField('secretScanAllowlist'));
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const temporaryPath = path.join(path.dirname(filePath), `.${SECRET_SCAN_ALLOWLIST_FILE}.${randomUUID()}.tmp`);
    try {
      const descriptor = fs.openSync(temporaryPath, 'wx', 0o600);
      try {
        fs.writeFileSync(descriptor, text, 'utf8');
        fs.fsyncSync(descriptor);
      } finally {
        fs.closeSync(descriptor);
      }
      // Synchronous compare/publication serializes app writes; no await can
      // permit another app request to replace a newly edited policy here.
      this.assertSaveVersion(repoPath, expectedVersion);
      if (getOpenGitControlAssetPath(repoPath, SECRET_SCAN_ALLOWLIST_FILE, nativeField('secretScanAllowlist')) !== filePath)
        throw new NativeMessageError('allowlist.changed');
      fs.renameSync(temporaryPath, filePath);
    } finally {
      fs.rmSync(temporaryPath, { force: true });
    }
    // Failure to create optional documentation must not misreport a saved policy.
    try {
      ensureOpenGitControlReadme(repoPath);
    } catch {
      // The allowlist itself has been durably saved.
    }
    return this.read(repoPath);
  }

  private assertSaveVersion(repoPath: string, expectedVersion: string): void {
    if (this.readForEditing(repoPath).version !== expectedVersion) throw new NativeMessageError('allowlist.changed');
  }

  addPaths(repoPath: string, paths: unknown, expectedVersion: unknown): RepositorySecretScanAllowlistDto {
    if (!Array.isArray(paths) || paths.length > 2000) throw new NativeMessageError('backend.repositorySecretScanAllowlist.repositoryRelativeFilePathsRequired');
    const current = this.read(repoPath);
    if (current.version !== expectedVersion) throw new NativeMessageError('allowlist.changed');
    const relativePaths = paths.map((value) => {
      if (typeof value !== 'string' || /[\r\n\0]/.test(value)) throw new NativeMessageError('backend.repositorySecretScanAllowlist.invalidAllowlistFilePath');
      const relativePath = value.replace(/\\/g, '/');
      if (
        !relativePath ||
        relativePath.startsWith('/') ||
        /^[a-z]:/i.test(relativePath) ||
        relativePath.split('/').some((part) => part === '..' || part === '.')
      ) {
        throw new NativeMessageError('backend.repositorySecretScanAllowlist.allowlistFilePathsMustRepositoryRelative');
      }
      return { filePath: relativePath };
    });
    const update = addFindingPathsToSecretScanAllowlistText(current.text, relativePaths);
    if (update.addedPaths.length === 0) return current;
    return this.save(repoPath, `${update.allowlistText}\n`, current.version);
  }
}

export const repositorySecretScanAllowlistFiles = new RepositorySecretScanAllowlistService();
