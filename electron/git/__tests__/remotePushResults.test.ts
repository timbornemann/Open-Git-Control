import { describe, expect, it } from 'vitest';
import { pushResult } from '../remotePushResults';

const target = { id: 'one', remoteName: 'origin', url: 'https://forge.example.test/repo.git', destinationRef: 'refs/heads/main', sourceOid: 'a'.repeat(40) };
const trace = (header: string) => `20:55:59.395939 http.c:874              <= Recv header: ${header}`;

describe('failed push diagnostics', () => {
  it('identifies a missing workflow scope from the first push porcelain record, even when stderr is generic', () => {
    const rejection = '[remote rejected] (refusing to allow an OAuth App to create or update workflow `.github/workflows/ci.yml` without `workflow` scope)';
    const stderr = "error: failed to push some refs to 'https://github.com/example/project.git'";
    const result = {
      stdout: `To https://github.com/example/project.git\n!\t${target.sourceOid}:${target.destinationRef}\t${rejection}\nDone\n`,
      stderr: [trace('HTTP/1.1 200 OK'), 'Writing objects: 100% (221/221), done.', stderr].join('\r\n'),
      exitCode: 1,
    };
    const failed = pushResult(target, result);
    expect(failed.status).toBe('rejected');
    expect(failed.gitError).toEqual({ kind: 'workflow-permission', exitCode: 1, output: stderr });
    expect(failed.refResults).toEqual([{ destinationRef: target.destinationRef, sourceOid: target.sourceOid, status: 'rejected', message: rejection }]);
    expect(pushResult({ ...target, grouped: true }, result).gitError).toBeUndefined();
  });

  it('preserves remote errors and porcelain rejections even when progress exceeds the diagnostic size limit', () => {
    const stderr = [
      trace('HTTP/1.1 401 Unauthorized'),
      '20:55:58.969449 http.c:915              == Info: Server auth using Basic with user example',
      '20:55:58.969449 http.c:874              => Send header: Authorization: Basic hidden-header',
      trace('HTTP/2 200 OK'),
      'remote: error: Push declined by server policy',
      'Enumerating objects: 221, done.',
      'Counting objects:   1% (3/221)\rCounting objects: 100% (221/221), done.',
      'Delta compression using up to 32 threads',
      'Compressing objects: 100% (210/210), done.',
      'Writing objects:  12% (27/221)\r'.repeat(800),
      'Writing objects: 100% (221/221), 940.47 KiB | 13.63 MiB/s, done.',
      'Total 221 (delta 3), reused 0 (delta 0), pack-reused 0 (from 0)',
      'remote: Resolving deltas:  66% (2/3)       \rremote: Resolving deltas: 100% (3/3), done.',
      'error: failed to push some refs',
    ].join('\r\n');
    const rejection = '[remote rejected] (pre-receive hook declined)';
    const result = pushResult(target, { stdout: `!\t${target.sourceOid}:${target.destinationRef}\t${rejection}\n`, stderr, exitCode: 1 });
    expect(result.status).toBe('rejected');
    expect(result.message).toContain(rejection);
    expect(result.refResults?.[0].message).toBe(rejection);
    expect(result.gitError?.kind).toBe('unknown');
    expect(result.gitError?.output).toContain('remote: error: Push declined by server policy\nerror: failed to push some refs');
    expect(result.gitError?.output).not.toMatch(/http\.c:|hidden-header|HTTP 401|objects:|compression|Total 221|Resolving deltas/);
  });

  it('retains the final HTTP failure, redacts Git errors and keeps the fallback message compact', () => {
    const stderr = [trace('HTTP/2 403 Forbidden'), trace('Server: example'), 'fatal: denied for https://user:private@forge.example.test/repo.git'].join('\n');
    const result = pushResult(target, { stderr, stdout: '', exitCode: 128 });
    expect(result.gitError).toMatchObject({ kind: 'authentication', exitCode: 128 });
    expect(result.message).toBe(result.gitError?.output);
    expect(result.message).toContain('HTTP 403 Forbidden\nfatal: denied');
    expect(result.message).not.toMatch(/private|Server: example/);
  });
});
