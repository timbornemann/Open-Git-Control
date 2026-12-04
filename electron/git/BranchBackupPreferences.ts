import * as path from 'node:path';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { writeTextFileAtomicallyAsync } from '../main-process/atomicFile';
import { cacheFileIdentityAsync } from '../main-process/cacheFileIdentity';
import { readUserDataObjectAsync } from '../main-process/userDataJson';

export type BackupPreferences = { enabled: boolean; directory: string | null; automatic: string[] };
export const defaultBackupPreferences = (): BackupPreferences => ({ enabled: false, directory: null, automatic: [] });
type PreferencesDocument = { preferences: BackupPreferences; raw: Record<string, unknown>; identity: string | null };

const isBackupPath = (value: unknown): value is string => typeof value === 'string' && !value.includes('\0') && path.isAbsolute(value);

export async function readBackupPreferences(file: string, localRepositories: () => string[]): Promise<PreferencesDocument> {
  const document = await readUserDataObjectAsync(file);
  if (document.status === 'missing') return { preferences: defaultBackupPreferences(), raw: {}, identity: null };
  if (document.status === 'valid' && document.value.version === undefined) {
    const { enabled, directory, automatic } = document.value;
    if (typeof enabled === 'boolean' && (directory === null || isBackupPath(directory)) && (automatic === undefined || Array.isArray(automatic))) {
      // Older versions stored only the global switch and the destination.
      const selected = automatic === undefined ? (enabled ? [...localRepositories()] : []) : automatic.filter(isBackupPath);
      return { preferences: { enabled, directory, automatic: selected }, raw: document.value, identity: document.identity };
    }
  }
  throw new NativeMessageError('backend.branchBackup.preferencesFileUnreadable', { path: file });
}

export async function writeBackupPreferences(file: string, source: PreferencesDocument, preferences: BackupPreferences): Promise<void> {
  let automatic: unknown[] = preferences.automatic;
  if (Array.isArray(source.raw.automatic)) {
    if (preferences.automatic === source.preferences.automatic) automatic = source.raw.automatic;
    else {
      // A selection edit owns only recognized repository paths. Keep other
      // entries in their original order and append newly selected paths.
      const selected = new Set(preferences.automatic);
      const previous = new Set(source.preferences.automatic);
      const retained = source.raw.automatic.filter((entry) => !isBackupPath(entry) || selected.has(entry));
      automatic = [...retained, ...preferences.automatic.filter((entry) => !previous.has(entry))];
    }
  }
  const contents = JSON.stringify({ ...source.raw, ...preferences, automatic });
  await writeTextFileAtomicallyAsync(file, contents, path.dirname(file), async () => (await cacheFileIdentityAsync(file)) === source.identity);
}
