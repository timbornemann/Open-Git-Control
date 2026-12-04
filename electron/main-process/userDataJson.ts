import * as fs from 'node:fs';
import * as path from 'node:path';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { readRepositoryFileBytes } from '../git/RepositoryFileRead';
import { identityFromStat } from './cacheFileIdentity';
import { parseUserDataObject } from './parseUserDataObject';
import { assertManagedPath, assertManagedPathAsync } from './storageSafety';

export type UserDataJson =
  { status: 'missing'; identity: null } | { status: 'valid'; value: Record<string, unknown>; identity: string } | { status: 'unreadable'; error: unknown };

const utf8 = new TextDecoder('utf-8', { fatal: true });

function decodeObject(data: Buffer, stat: fs.Stats): UserDataJson {
  return { status: 'valid', value: parseUserDataObject(utf8.decode(data)), identity: identityFromStat(stat) };
}

function readFailure(error: unknown): UserDataJson {
  return (error as NodeJS.ErrnoException | null)?.code === 'ENOENT' ? { status: 'missing', identity: null } : { status: 'unreadable', error };
}

/** Return the full document. Each store validates its format and projects the fields it understands. */
export function readUserDataObject(file: string, root = path.dirname(file)): UserDataJson {
  try {
    assertManagedPath(root, file);
    const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
    try {
      const stat = fs.fstatSync(fd);
      if (!stat.isFile()) throw new NativeMessageError('backend.repositoryFileRead.onlyRegularFilesCanRead');
      return decodeObject(fs.readFileSync(fd), stat);
    } finally {
      fs.closeSync(fd);
    }
  } catch (error) {
    return readFailure(error);
  }
}

export async function readUserDataObjectAsync(file: string, root = path.dirname(file)): Promise<UserDataJson> {
  try {
    await assertManagedPathAsync(root, file);
    const { data, stat } = await readRepositoryFileBytes(file, 16 * 1024 ** 2);
    return decodeObject(data, stat);
  } catch (error) {
    return readFailure(error);
  }
}
