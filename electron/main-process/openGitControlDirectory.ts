import { nativeField, type NativeField } from '../nativeField';
import { createHash } from 'node:crypto';
import { nativeMessage } from './nativeMessage';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import * as fs from 'fs';
import * as path from 'path';
import { resolveRepositoryPathForCreate } from '../git/RepositoryPathSafety';
import { writeTextFileAtomically } from './atomicFile';
import { readBoundedTextFile } from './boundedTextFile';

export const OPEN_GIT_CONTROL_DIRECTORY = '.Open-Git-Control';
export const OPEN_GIT_CONTROL_README_FILE = 'README.md';

// Only upgrade these two historical, app-generated templates. A custom file or a
// README already generated in any supported language belongs to the repository.
const legacyReadmeDigests = new Set([
  '0536fa0b6b2312b62af2dbcac728af79652733d7d6240e04456621e8d2d94d48',
  'cf231dedfc8ec27989e8794d8d787e780eaeb71625c8513f474202b9f27a1fda',
]);

const pathExistsWithoutFollowingLinks = (filePath: string): boolean => {
  try {
    fs.lstatSync(filePath);
    return true;
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
};

export function getOpenGitControlAssetPath(repoPath: string, fileName: string, label: NativeField): string {
  const physicalRepoPath = fs.realpathSync(repoPath);
  const directoryPath = path.join(physicalRepoPath, OPEN_GIT_CONTROL_DIRECTORY);
  if (pathExistsWithoutFollowingLinks(directoryPath) && fs.lstatSync(directoryPath).isSymbolicLink()) {
    throw new NativeMessageError('backend.openGitControlDirectory.openGitControlDirectoryCannotSymbolicLink');
  }
  return resolveRepositoryPathForCreate(physicalRepoPath, `${OPEN_GIT_CONTROL_DIRECTORY}/${fileName}`, label);
}

export function ensureOpenGitControlReadme(repoPath: string): void {
  const readmePath = getOpenGitControlAssetPath(repoPath, OPEN_GIT_CONTROL_README_FILE, nativeField('openGitControlREADMEPath'));
  if (!pathExistsWithoutFollowingLinks(readmePath)) {
    writeTextFileAtomically(readmePath, nativeMessage('repositoryData.readme'));
    return;
  }
  // A custom README is user data. Only inspect small regular files for the
  // exact legacy text; do not load an arbitrary committed file into memory.
  const stats = fs.lstatSync(readmePath);
  if (!stats.isFile() || stats.size > 64 * 1024) return;
  const existing = readBoundedTextFile(readmePath, 64 * 1024, nativeField('openGitControlREADME'));
  if (legacyReadmeDigests.has(createHash('sha256').update(existing).digest('hex'))) {
    writeTextFileAtomically(readmePath, nativeMessage('repositoryData.readme'));
  }
}
