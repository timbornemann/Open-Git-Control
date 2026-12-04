import { NativeMessageError } from '../../src/shared/nativeTranslation';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { readRepositoryFileBytes } from '../git/RepositoryFileRead';

function managedPathEntries(root: string, file: string): string[] {
  const relative = path.relative(root, file);
  if (path.isAbsolute(relative) || relative === '..' || relative.startsWith(`..${path.sep}`))
    throw new NativeMessageError('backend.storageSafety.storagePathOutsideManagedRoot');
  let current = path.resolve(root);
  const paths = [current];
  for (const segment of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    paths.push(current);
  }
  return paths;
}

function assertStorageEntry(stat: fs.Stats, ancestor: boolean): void {
  if (stat.isSymbolicLink()) throw new NativeMessageError('backend.storageSafety.redirectedStoragePathsProtected');
  // Windows can report ENOENT for a child of a regular file.
  if (ancestor && !stat.isDirectory()) throw new NativeMessageError('backend.storageSafety.parentMustBeDirectory');
}

/** Do not follow a redirected managed root, ancestor or entry, even for inventory. */
export function assertManagedPath(root: string, file: string): void {
  const paths = managedPathEntries(root, file);
  for (const candidate of paths) {
    try {
      assertStorageEntry(fs.lstatSync(candidate), candidate !== paths.at(-1));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
}
export function readStorageJson(root: string, file: string): unknown {
  assertManagedPath(root, file);
  if (fs.statSync(file).size > 16 * 1024 ** 2) throw new NativeMessageError('backend.storageSafety.storageMetadataExceedsReadLimit');
  return JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
}

export async function assertManagedPathAsync(root: string, file: string): Promise<void> {
  const paths = managedPathEntries(root, file);
  for (const candidate of paths) {
    try {
      assertStorageEntry(await fs.promises.lstat(candidate), candidate !== paths.at(-1));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
}

export async function readStorageJsonAsync(root: string, file: string, maxBytes = 16 * 1024 ** 2): Promise<unknown> {
  await assertManagedPathAsync(root, file);
  return JSON.parse((await readRepositoryFileBytes(file, maxBytes)).data.toString('utf8')) as unknown;
}
