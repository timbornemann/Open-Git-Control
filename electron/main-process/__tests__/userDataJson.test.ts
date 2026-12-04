import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { cacheFileIdentity } from '../cacheFileIdentity';
import { readUserDataObject, readUserDataObjectAsync } from '../userDataJson';

const temp = fs.realpathSync.native(os.tmpdir());
let profile: string;
beforeEach(() => {
  profile = fs.mkdtempSync(path.join(temp, 'ogc-user-data-json-'));
});
afterEach(() => {
  if (path.dirname(path.resolve(profile)) !== temp || !path.basename(profile).startsWith('ogc-user-data-json-')) throw new Error('Invalid fixture path');
  fs.rmSync(profile, { recursive: true, force: true });
});

it.each([
  ['sync', readUserDataObject],
  ['async', readUserDataObjectAsync],
] as const)('distinguishes missing, readable and unreadable documents (%s)', async (_kind, read) => {
  const file = path.join(profile, 'data.json');
  expect(await read(file)).toEqual({ status: 'missing', identity: null });
  fs.writeFileSync(file, '{"futureField":42}');
  expect(await read(file)).toEqual({ status: 'valid', value: { futureField: 42 }, identity: cacheFileIdentity(file) });
  fs.writeFileSync(file, '{"futureId":9223372036854775807}');
  expect(await read(file)).toMatchObject({ status: 'unreadable' });

  // existsSync is also false when a parent is a file. Creating a replacement
  // from defaults is only appropriate for an actual ENOENT.
  const inaccessible = path.join(file, 'data.json');
  expect(fs.existsSync(inaccessible)).toBe(false);
  expect(await read(inaccessible, profile)).toMatchObject({ status: 'unreadable' });
});
