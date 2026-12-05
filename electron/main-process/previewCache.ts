import { app, safeStorage } from 'electron';
import { promises as fs } from 'fs';
import * as path from 'path';
import { createHash, randomUUID } from 'crypto';
import { DISK_CACHE_BYTES, MAX_SNAPSHOT_BYTES, MEMORY_CACHE_BYTES, isPreviewSnapshot, type PreviewSnapshot } from '../../src/shared/cache/resource';
import { isSecureStorageAvailable } from './secureStore';
import { repositoryPathKey } from './activeRepositoryAuthorization';
import { cacheLastUsed, leaseStorage, recordCacheUse } from './managedStorage';
import { assertManagedPathAsync } from './storageSafety';
import { mayReplaceCacheAsync } from './cacheReplacement';

const cacheDirectory = () => path.join(app.getPath('userData'), 'preview-cache-v1');
let writeQueue = Promise.resolve();
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const validPlanner = (data: unknown) =>
  object(data) &&
  data.version === 1 &&
  Array.isArray(data.projects) &&
  Array.isArray(data.items) &&
  data.projects.every(
    (p) =>
      object(p) &&
      typeof p.id === 'string' &&
      typeof p.name === 'string' &&
      typeof p.description === 'string' &&
      ['repository', 'planned'].includes(String(p.kind)),
  ) &&
  data.items.every(
    (i) =>
      object(i) &&
      typeof i.id === 'string' &&
      typeof i.projectId === 'string' &&
      typeof i.title === 'string' &&
      Array.isArray(i.tags) &&
      typeof i.status === 'string' &&
      typeof i.priority === 'string',
  );
const validRuns = (data: unknown) =>
  object(data) &&
  typeof data.hasMore === 'boolean' &&
  Array.isArray(data.runs) &&
  data.runs.every((run) => object(run) && typeof run.id === 'number' && typeof run.name === 'string' && typeof run.status === 'string');
const validRelease = (data: unknown) =>
  object(data) &&
  Array.isArray(data.existingTags) &&
  data.existingTags.every((tag) => typeof tag === 'string') &&
  Array.isArray(data.commitsSinceLastRelease) &&
  typeof data.commitsTarget === 'string';
const validRunConfig = (data: unknown) =>
  object(data) &&
  typeof data.exists === 'boolean' &&
  typeof data.configPath === 'string' &&
  object(data.availableActions) &&
  Array.isArray(data.templates) &&
  (data.config === null || (object(data.config) && data.config.version === 1 && object(data.config.actions)));

const validRepositorySummary = (data: unknown, key: PreviewSnapshot['key']) =>
  key[1] === 'git' &&
  key.length === 4 &&
  object(data) &&
  Object.keys(data).every((field) => ['repoPath', 'changeCount', 'checkedAt', 'statusFingerprint'].includes(field)) &&
  (data.statusFingerprint === undefined || (typeof data.statusFingerprint === 'string' && /^[a-f0-9]{64}$/.test(data.statusFingerprint))) &&
  typeof data.repoPath === 'string' &&
  data.repoPath.length > 0 &&
  data.repoPath.length <= 4096 &&
  repositoryPathKey(data.repoPath) === repositoryPathKey(key[2]) &&
  Number.isSafeInteger(data.changeCount) &&
  Number(data.changeCount) >= 0 &&
  typeof data.checkedAt === 'number' &&
  Number.isFinite(data.checkedAt) &&
  data.checkedAt > 0 &&
  data.checkedAt <= Date.now() + 60_000;

/** Validate the allowed DTO shape as well as the envelope, so damaged files
 * cannot install malformed arrays/objects in a view. */
export function validatePreview(value: unknown): value is PreviewSnapshot {
  if (!isPreviewSnapshot(value)) return false;
  const operation = value.key[3];
  const response = value.data;
  if (!object(response) || response.success !== true || !('data' in response)) return false;
  const data = response.data;
  switch (operation) {
    case 'getData':
      return validPlanner(data);
    case 'getCommitLogPage':
      return object(data) && typeof data.raw === 'string' && typeof data.hasMore === 'boolean';
    case 'getWorkingTreeSnapshot':
      return object(data) && typeof data.repoPath === 'string' && typeof data.snapshotId === 'string' && typeof data.statusRaw === 'string';
    case 'getRepositoryChangeSummary':
      return validRepositorySummary(data, value.key);
    case 'getRepoOriginUrl':
      return typeof data === 'string' || data === null;
    case 'command':
      return typeof data === 'string';
    case 'listWorkingDirectory':
      return Array.isArray(data) && data.every((e) => object(e) && typeof e.path === 'string' && typeof e.name === 'string');
    case 'getPullRequests':
      return (
        Array.isArray(data) &&
        data.every(
          (pr) => object(pr) && typeof pr.number === 'number' && typeof pr.title === 'string' && typeof pr.head === 'string' && typeof pr.base === 'string',
        )
      );
    case 'getBranches':
      return Array.isArray(data) && data.every((branch) => typeof branch === 'string');
    case 'getWorkflowRunsPage':
      return validRuns(data);
    case 'getRepository':
      return (
        object(data) &&
        typeof data.owner === 'string' &&
        typeof data.repo === 'string' &&
        typeof data.defaultBranch === 'string' &&
        typeof data.fork === 'boolean'
      );
    case 'getReleaseContext':
      return validRelease(data);
    case 'getConfig':
      return validRunConfig(data);
    default:
      return false;
  }
}

async function loadPreviewCache(allowedScope: (snapshot: PreviewSnapshot) => boolean): Promise<PreviewSnapshot[]> {
  const directory = cacheDirectory();
  let names: string[];
  try {
    await assertManagedPathAsync(app.getPath('userData'), directory);
    names = await fs.readdir(directory);
  } catch {
    return [];
  }
  const snapshots: PreviewSnapshot[] = [];
  let bytes = 0;
  // Bounded sequential reads avoid a burst of disk IO during window startup.
  for (const name of names) {
    if (!/^[a-f0-9]{64}\.json$/.test(name)) continue;
    const file = path.join(directory, name);
    try {
      await assertManagedPathAsync(app.getPath('userData'), file);
      const stat = await fs.stat(file);
      if (stat.size > MAX_SNAPSHOT_BYTES * 2) {
        continue;
      }
      const stored: unknown = JSON.parse(await fs.readFile(file, 'utf8'));
      const entry =
        object(stored) && typeof stored.encrypted === 'string'
          ? isSecureStorageAvailable()
            ? JSON.parse(safeStorage.decryptString(Buffer.from(stored.encrypted, 'base64')))
            : null
          : stored;
      if (!validatePreview(entry) || (entry.key[1] === 'github' && !(object(stored) && typeof stored.encrypted === 'string'))) {
        continue;
      }
      if (name !== `${createHash('sha256').update(JSON.stringify(entry.key)).digest('hex')}.json`) continue;
      if (allowedScope(entry)) {
        const size = JSON.stringify(entry).length * 2;
        if (bytes + size > MEMORY_CACHE_BYTES) continue;
        bytes += size;
        snapshots.push(entry);
        // Startup hydration is provisional; only a subsequent live read/write counts as use.
      }
    } catch {
      // Preserve unreadable and future formats for diagnosis.
    }
  }
  return snapshots;
}
export function readPreviewCache(allowedScope: (snapshot: PreviewSnapshot) => boolean): Promise<PreviewSnapshot[]> {
  const request = writeQueue
    .catch(() => {})
    .then(async () => {
      const release = leaseStorage(cacheDirectory());
      try {
        return await loadPreviewCache(allowedScope);
      } finally {
        release();
      }
    });
  writeQueue = request.then(
    () => {},
    () => {},
  );
  return request;
}

export function savePreviewCache(input: unknown[], allowedScope: (snapshot: PreviewSnapshot) => boolean): Promise<void> {
  // Capture the authorization decision before queueing IO; a later account
  // switch must not grant an old renderer response access to another scope.
  const entries = input.slice(0, 100).filter((entry): entry is PreviewSnapshot => validatePreview(entry) && allowedScope(entry));
  writeQueue = writeQueue
    .catch(() => {})
    .then(async () => {
      const directory = cacheDirectory();
      const root = app.getPath('userData');
      const release = leaseStorage(directory);
      try {
        await assertManagedPathAsync(root, directory);
        await fs.mkdir(directory, { recursive: true });
        const inventory = await readPreviewInventory(root, directory);
        for (const entry of entries) {
          let raw = JSON.stringify(entry);
          if (Buffer.byteLength(raw) > MAX_SNAPSHOT_BYTES) continue;
          if (entry.key[1] === 'github') {
            if (!isSecureStorageAvailable()) continue;
            raw = JSON.stringify({ encrypted: safeStorage.encryptString(raw).toString('base64') });
          }
          const file = path.join(directory, `${createHash('sha256').update(JSON.stringify(entry.key)).digest('hex')}.json`);
          const temporary = `${file}.${randomUUID()}.tmp`;
          await assertManagedPathAsync(root, temporary);
          if (!(await mayReplaceCacheAsync(root, file, validatePreview))) continue;
          const prior = inventory.sizes.get(file) ?? 0;
          const bytes = Buffer.byteLength(raw);
          await trimPreviewInventory(root, inventory, DISK_CACHE_BYTES - bytes + prior, file);
          if (inventory.bytes - prior + bytes > DISK_CACHE_BYTES) continue;
          try {
            const handle = await fs.open(temporary, 'wx', 0o600);
            try {
              await handle.writeFile(raw);
              await handle.sync();
            } finally {
              await handle.close();
            }
            await assertManagedPathAsync(root, temporary);
            if (!(await mayReplaceCacheAsync(root, file, validatePreview))) continue;
            await fs.rename(temporary, file);
            inventory.sizes.set(file, bytes);
            inventory.bytes += bytes - prior;
          } finally {
            await assertManagedPathAsync(root, temporary);
            await fs.rm(temporary, { force: true });
          }
          recordCacheUse(file);
        }
        await trimPreviewInventory(root, inventory, DISK_CACHE_BYTES);
      } finally {
        release();
      }
    });
  return writeQueue;
}

type PreviewInventory = { sizes: Map<string, number>; bytes: number };

async function readPreviewInventory(root: string, directory: string): Promise<PreviewInventory> {
  await assertManagedPathAsync(root, directory);
  const entries = await Promise.all(
    (await fs.readdir(directory))
      .filter((name) => /^[a-f0-9]{64}\.json$/.test(name))
      .map(async (name) => {
        const file = path.join(directory, name);
        await assertManagedPathAsync(root, file);
        const stat = await fs.stat(file);
        return [file, stat.size] as const;
      }),
  );
  return { sizes: new Map(entries), bytes: entries.reduce((sum, [, size]) => sum + size, 0) };
}

async function trimPreviewInventory(root: string, inventory: PreviewInventory, maxBytes: number, replacing?: string): Promise<void> {
  if (inventory.bytes <= maxBytes) return;
  // Unknown formats occupy space, but only a verified preview may be evicted.
  const now = Date.now();
  const oldest = [...inventory.sizes].map(([file, size]) => ({ file, size, used: cacheLastUsed(file) ?? now })).sort((a, b) => a.used - b.used);
  for (const { file, size } of oldest) {
    if (file === replacing || !(await mayReplaceCacheAsync(root, file, validatePreview))) continue;
    await assertManagedPathAsync(root, file);
    await fs.unlink(file);
    inventory.bytes -= size;
    inventory.sizes.delete(file);
    if (inventory.bytes <= maxBytes) break;
  }
}

export async function trimPreviewCache(directory = cacheDirectory(), maxBytes = DISK_CACHE_BYTES, replacing?: string) {
  const root = app.getPath('userData');
  const inventory = await readPreviewInventory(root, directory);
  await trimPreviewInventory(root, inventory, maxBytes, replacing);
  return inventory.bytes;
}
