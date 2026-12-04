import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { readBackupPreferences, writeBackupPreferences } from '../BranchBackupPreferences';
import { BranchBackupService } from '../BranchBackupService';
import { BranchTipJournal } from '../BranchTipJournal';
import { GitRunner } from '../GitRunner';
import { RepositoryHeadService } from '../RepositoryHeadService';

const temp = fs.realpathSync.native(os.tmpdir());
let profile: string;
let file: string;
let runner: GitRunner;
let service: BranchBackupService | undefined;

function start(repositories: string[] = []) {
  const heads = new RepositoryHeadService(runner);
  const tips = new BranchTipJournal(path.join(profile, 'tips'), runner);
  service = new BranchBackupService(profile, runner, heads, tips, () => repositories);
  return service;
}

beforeEach(() => {
  profile = fs.mkdtempSync(path.join(temp, 'ogc-backup-preferences-'));
  file = path.join(profile, 'branch-backups.json');
  runner = new GitRunner();
});

afterEach(async () => {
  await service?.dispose();
  service = undefined;
  await runner.close();
  if (path.dirname(path.resolve(profile)) !== temp || !path.basename(profile).startsWith('ogc-backup-preferences-')) throw new Error('Invalid fixture path');
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

it.each([
  ['truncated JSON', Buffer.from('{"enabled":true,')],
  ['an array', Buffer.from('[]')],
  ['a malformed legacy destination', Buffer.from('{"enabled":true,"directory":42}')],
  ['a malformed selection', Buffer.from('{"enabled":true,"directory":null,"automatic":"future selection"}')],
  ['an unfamiliar version with a legacy-shaped selection', Buffer.from('{"version":2,"enabled":false,"directory":null}')],
  ['an unfamiliar version with a current-shaped selection', Buffer.from('{"version":2,"enabled":false,"directory":null,"automatic":[]}')],
  ['malformed UTF-8 inside a string', Buffer.concat([Buffer.from('{"enabled":false,"directory":null,"extra":"'), Buffer.from([0xff]), Buffer.from('"}')])],
])('preserves %s at startup and when enabling automatic backups', async (_label, original) => {
  fs.writeFileSync(file, original);
  const backups = start();
  await backups.overview();
  expect(fs.readFileSync(file)).toEqual(original);
  await expect(backups.enable(true)).rejects.toThrow('branch-backups.json');
  expect(fs.readFileSync(file)).toEqual(original);
  expect((await backups.overview()).enabled).toBe(false);
});

it('rechecks the file on update and uses a repaired file without restarting', async () => {
  const backups = start();
  expect((await backups.overview()).enabled).toBe(false);
  expect(fs.existsSync(file)).toBe(false);
  const damaged = '{"directory":';
  fs.writeFileSync(file, damaged);
  await expect(backups.enable(true)).rejects.toThrow('branch-backups.json');
  expect(fs.readFileSync(file, 'utf8')).toBe(damaged);

  const directory = path.join(profile, 'restored');
  const restored = { enabled: false, directory, automatic: [path.join(profile, 'archived')], extra: { generation: 2 } };
  fs.writeFileSync(file, JSON.stringify(restored));
  expect(await backups.enable(true)).toMatchObject({ enabled: true, directory });
  expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({ ...restored, enabled: true });
});

it('keeps unrecognized selection entries and extra fields while ordinary changes are queued', async () => {
  const selected = path.join(profile, 'first');
  const second = path.join(profile, 'second');
  const extra = { futureSetting: ['value'] };
  const opaque = { key: 'future-repository-id' };
  const automatic = [selected, opaque, 'unknown relative path'];
  fs.writeFileSync(file, JSON.stringify({ enabled: false, directory: null, automatic, ...extra }));
  const backups = start([selected, second]);
  expect((await backups.overview()).repositories.map((repo) => repo.automatic)).toEqual([true, false]);
  await backups.resetDirectory();
  expect(JSON.parse(fs.readFileSync(file, 'utf8')).automatic).toEqual(automatic);
  await Promise.all([backups.setSelection({ repoPath: selected, automatic: false }), backups.setSelection({ repoPath: second, automatic: true })]);
  expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({
    enabled: false,
    directory: null,
    automatic: [opaque, 'unknown relative path', second],
    ...extra,
  });
  await backups.setSelection({ automatic: false });
  expect(JSON.parse(fs.readFileSync(file, 'utf8')).automatic).toEqual([opaque, 'unknown relative path']);
});

it('migrates only the legacy selection while retaining unknown legacy fields', async () => {
  const extra = { destinationInfo: { originalName: 'archive' } };
  const legacy = { enabled: false, directory: null, ...extra };
  fs.writeFileSync(file, JSON.stringify(legacy));
  await start().overview();
  expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({ ...legacy, automatic: [] });
});

it('preserves both copies of an unrelated path on individual and bulk changes until the repository is registered again', async () => {
  const first = path.join(profile, 'first');
  const second = path.join(profile, 'second');
  const archived = path.join(profile, 'temporarily-unregistered');
  const registered = [first, second];
  const opaque = { repoId: 55 };
  fs.writeFileSync(file, JSON.stringify({ enabled: false, directory: null, automatic: [archived, first, opaque, archived] }));
  const backups = start(registered);
  const saved = () => JSON.parse(fs.readFileSync(file, 'utf8')).automatic;
  await backups.setSelection({ repoPath: first, automatic: false });
  expect(saved()).toEqual([archived, opaque, archived]);
  await backups.setSelection({ automatic: true });
  expect(saved()).toEqual([archived, opaque, archived, first, second]);
  await backups.setSelection({ automatic: false });
  expect(saved()).toEqual([archived, opaque, archived]);

  registered.push(archived);
  expect((await backups.overview()).repositories.find((repo) => repo.repoPath === archived)?.automatic).toBe(true);
});

it.each(['missing', 'valid'])('preserves a file replaced after a %s snapshot was read', async (initial) => {
  if (initial === 'valid') fs.writeFileSync(file, JSON.stringify({ enabled: false, directory: null, automatic: [] }));
  const source = await readBackupPreferences(file, () => []);
  const restored = JSON.stringify({ enabled: false, directory: path.join(profile, 'restored'), automatic: [] });
  fs.writeFileSync(file, restored);

  await expect(writeBackupPreferences(file, source, { ...source.preferences, enabled: true })).rejects.toThrow();
  expect(fs.readFileSync(file, 'utf8')).toBe(restored);
});
