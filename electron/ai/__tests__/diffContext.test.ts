import { describe, expect, it } from 'vitest';
import { buildStructuredDiffContext, deriveStatsFromDiff, parseNumstatReport } from '../diffContext';

it('distinguishes header-like content from file paths across a multi-file diff', () => {
  const diff = [
    'diff --git a/query.sql b/query.sql',
    '--- a/query.sql',
    '+++ b/query.sql',
    '@@ -1 +1 @@',
    '--- old comment',
    '+SELECT 1;',
    'diff --git a/notes.txt b/notes.txt',
    '--- a/notes.txt',
    '+++ b/notes.txt',
    '@@ -0,0 +1 @@',
    '+++ b/query.sql',
  ].join('\n');
  expect(buildStructuredDiffContext(diff)).toEqual(['hunk @@ -1 +1 @@', '--- old comment', '+SELECT 1;', 'hunk @@ -0,0 +1 @@', '+++ b/query.sql']);
  expect(deriveStatsFromDiff(diff)).toEqual({ additions: 2, deletions: 1 });
});

describe('parseNumstatReport', () => {
  it('assigns renamed-file stats to the destination path used by the snapshot', () => {
    const report = [
      '4\t2\tsrc/{old-name => new-name}.ts',
      '4\t2\t"src/{old name => new name}.ts"',
      '1\t0\t{old-dir => new-dir}/nested/file.ts',
      '3\t1\told.txt => new.txt',
      '2\t1\t"literal -> name.txt"',
      '5\t4\t"literal => name.txt"',
    ].join('\n');

    const stats = parseNumstatReport(report);

    expect(stats.get('src/new-name.ts')).toEqual({ additions: 4, deletions: 2, isBinary: false });
    expect(stats.get('src/new name.ts')).toEqual({ additions: 4, deletions: 2, isBinary: false });
    expect(stats.get('new-dir/nested/file.ts')).toEqual({ additions: 1, deletions: 0, isBinary: false });
    expect(stats.get('new.txt')).toEqual({ additions: 3, deletions: 1, isBinary: false });
    expect(stats.get('literal -> name.txt')).toEqual({ additions: 2, deletions: 1, isBinary: false });
    expect(stats.get('literal => name.txt')).toEqual({ additions: 5, deletions: 4, isBinary: false });
    expect(stats.has('src/{old-name => new-name}.ts')).toBe(false);
  });
});
