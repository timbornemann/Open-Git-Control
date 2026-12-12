const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { writeUninstallResources } = require('../../packaging/windows-uninstall.cjs');

const windows = { skip: process.platform !== 'win32' };
const cleanup = path.resolve(__dirname, '../../packaging/windows/uninstall.ps1');
const profile = 'roaming/Open-Git-Control/';
const recovery = 'roaming/Open-Git-Control-Recovery/';
const updater = 'local/open-git-control-updater/';
const temp = 'temp/open-git-control-workspaces/';

function fixture(t) {
  const base = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(base, 'ogc-uninstall-test-'));
  t.after(() => {
    const target = fs.realpathSync(root);
    assert.equal(path.dirname(target), base);
    assert.match(path.basename(target), /^ogc-uninstall-test-[\w-]+$/);
    fs.rmSync(target, { recursive: true, force: true });
  });
  const file = (name) => path.join(root, name);
  const put = (name, data = name) => {
    fs.mkdirSync(path.dirname(file(name)), { recursive: true });
    fs.writeFileSync(file(name), data);
  };
  const run = (script) => {
    // The production entry point is never invoked. Every root passed to a
    // cleanup function is an immediate child of this test's temporary folder.
    const code = [
      "$ProgressPreference = 'SilentlyContinue'",
      '. $env:OGC_TEST_SCRIPT',
      'Set-Location -LiteralPath $env:OGC_TEST_ROOT',
      '$program = Join-Path $env:OGC_TEST_ROOT program',
      '$roaming = Join-Path $env:OGC_TEST_ROOT roaming',
      '$local = Join-Path $env:OGC_TEST_ROOT local',
      '$tempRoot = Join-Path $env:OGC_TEST_ROOT temp',
      script,
    ].join('\n');
    return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(code, 'utf16le').toString('base64')], {
      env: { ...process.env, OGC_TEST_SCRIPT: cleanup, OGC_TEST_ROOT: root },
      windowsHide: true,
      encoding: 'utf8',
      timeout: 60000,
    });
  };
  return { file, put, run, exists: (name) => fs.existsSync(file(name)), read: (name) => fs.readFileSync(file(name), 'utf8') };
}

test('embeds only packaged program paths and translates installer languages with an English fallback', (t) => {
  const f = fixture(t);
  f.put('program/locales/de.pak');
  f.put('program/resources/app.asar');
  f.put('other/private');
  writeUninstallResources(f.file('program'), f.file('other'), { installerLanguages: ['en', 'de', 'zh_CN', 'es_ES', 'fr'] });
  assert.deepEqual(JSON.parse(f.read('other/uninstall-files.json')), [
    'locales/de.pak',
    'resources/app-update.yml',
    'resources/app.asar',
    'resources/elevate.exe',
  ]);
  const strings = f.read('other/uninstall-messages.nsh');
  for (const [lcid, language] of [
    [1031, 'de'],
    [1033, 'en'],
    [2052, 'zh-CN'],
    [3082, 'es'],
    [1036, 'en'],
  ]) {
    const messages = require('../../src/locales/' + language + '/native.json').uninstall;
    for (const [key, value] of Object.entries(messages)) assert.ok(strings.includes('LangString ogc_' + key + ' ' + lcid + ' "' + value + '"'));
  }
});

test('removes settings, credentials, caches, updater, recovery and owned inactive workspaces', windows, (t) => {
  const f = fixture(t);
  const key = 'a'.repeat(64);
  const id = randomUUID();
  const bin = 'bin/3.3.2/' + key.slice(0, 32) + '/Open-Git-Control-Recovery.exe';
  const operation = 'installations/' + key + '/operations/' + id + '/';
  const shortcut = 'roaming/Microsoft/Windows/Start Menu/Programs/Open-Git-Control Recovery.lnk';
  const known = [
    profile + 'settings.json',
    profile + 'repos.json',
    profile + 'github-token.bin',
    profile + 'hosting-credentials.json',
    profile + 'commit-stats-v1.jsonl',
    profile + 'repository-analytics/v1/' + key + '/snapshot.json',
    profile + 'Cache/Cache_Data/index-dir/the-real-index',
    profile + 'Code Cache/js/ab12ab12ab12ab12_0',
    profile + 'Partitions/ogc-inactive-code-maintenance/Local Storage/leveldb/MANIFEST-00001',
    profile + 'blob_storage/' + id + '/' + randomUUID(),
    profile + '.settings.json.123.' + id + '.tmp',
    profile + 'Network/Cookies-journal',
    profile + 'GPUCache/data_1',
    profile + 'run-approvals.json',
    updater + 'installer.exe',
    updater + 'current.blockmap',
    updater + 'pending/0-temp-Open-Git-Control-3.3.2-win-x64.exe',
    updater + 'pending/update-info.json',
    updater + 'pending/Open-Git-Control-3.3.2-win-x64.exe',
    recovery + bin,
    recovery + 'installations/' + key + '/installation.json',
    recovery + operation + 'operation.json',
    recovery + operation + 'profile-backup/backup.json',
    recovery + operation + 'profile-backup/data/openai-api-key.bin',
    recovery + 'windows-installer/install.guard',
    temp + 'ogc-a/broker.json',
  ];
  for (const name of known) f.put(name);
  f.put(
    temp + 'ogc-a/.ogc-workspace.json',
    JSON.stringify({ version: 1, application: 'Open-Git-Control', directory: 'ogc-a', id, pid: 2147483647, createdAt: 123 }),
  );
  f.put(shortcut + '.placeholder');
  f.run(
    [
      "$programs = Join-Path $roaming 'Microsoft/Windows/Start Menu/Programs'",
      "$link = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $programs 'Open-Git-Control Recovery.lnk'))",
      "$link.TargetPath = Join-Path $roaming 'Open-Git-Control-Recovery/" + bin + "'",
      '$link.Save()',
      // Hosted Windows runners can pass a short TEMP path while the shell stores the long target.
      '$shortRoot = (New-Object -ComObject Scripting.FileSystemObject).GetFolder($env:OGC_TEST_ROOT).ShortPath',
      "$roaming = Join-Path $shortRoot 'roaming'",
      'Remove-OgcUserData $roaming $local $tempRoot',
      'Remove-OgcUserData $roaming $local $tempRoot',
    ].join('\n'),
  );
  for (const name of [profile, recovery, updater, temp, shortcut, ...known]) assert.equal(f.exists(name), false, name);
  assert.ok(f.exists(shortcut + '.placeholder'));
});

for (const owner of ['roaming', 'other-profile']) {
  test('checks the owner of a recovery shortcut with a short target path in ' + owner, windows, (t) => {
    const f = fixture(t);
    const target = owner + '/Open-Git-Control-Recovery/bin/3.3.2/' + 'a'.repeat(32) + '/Open-Git-Control-Recovery.exe';
    const shortcut = 'roaming/Microsoft/Windows/Start Menu/Programs/Open-Git-Control Recovery.lnk';
    f.put(target);
    f.put(shortcut + '.placeholder');
    f.run(
      [
        `$link = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $env:OGC_TEST_ROOT '${shortcut}'))`,
        `$link.TargetPath = (New-Object -ComObject Scripting.FileSystemObject).GetFile((Join-Path $env:OGC_TEST_ROOT '${target}')).ShortPath`,
        '$link.Save()',
        'Remove-OgcUserData $roaming $local $tempRoot',
      ].join('\n'),
    );
    assert.equal(f.exists(shortcut), owner !== 'roaming');
    assert.equal(f.exists(target), owner !== 'roaming');
  });
}

test('preserves actual Git repositories, worktrees, bare repos, backups, junctions and unowned data', windows, (t) => {
  const f = fixture(t);
  const git = (...args) => execFileSync('git', args, { windowsHide: true });
  const outside = f.file('my-repository');
  git('init', '-q', outside);
  git('-C', outside, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-q', '--allow-empty', '-m', 'test');
  fs.mkdirSync(f.file(profile + 'Code Cache'), { recursive: true });
  git('-C', outside, 'worktree', 'add', '-q', '--detach', f.file(profile + 'Code Cache/js'));
  git('init', '-q', '--bare', f.file(profile + 'GPUCache'));
  git('init', '-q', f.file(profile + 'Network'));
  const id = randomUUID();
  const protectedFiles = [
    'my-repository/index',
    'my-repository/.Open-Git-Control/planning.json',
    profile + 'Code Cache/js/index',
    profile + 'GPUCache/data_1',
    profile + 'Network/Cookies',
    profile + 'unrelated.txt',
    profile + 'Cache/my-document.md',
    profile + 'Repository-Backups/a/project.bundle',
    profile + 'branch-repair-snapshots/repair.json',
    recovery + 'installations/' + 'a'.repeat(64) + '/operations/' + id + '/profile-backup/data/Repository-Backups/git.bundle',
    temp + 'unknown/message.txt',
    temp + 'running/message.txt',
    updater + 'pending/unrelated.exe',
  ];
  for (const name of protectedFiles) f.put(name);
  f.put(
    temp + 'running/.ogc-workspace.json',
    JSON.stringify({ version: 1, application: 'Open-Git-Control', directory: 'running', id, pid: process.pid, createdAt: 1 }),
  );
  f.put(temp + 'unknown/.ogc-workspace.json', '{');
  f.put(profile + 'repos.json', JSON.stringify([outside]));
  f.put(profile + 'branch-backups.json', JSON.stringify({ directory: outside }));
  fs.symlinkSync(outside, f.file(profile + 'Cache/Cache_Data'), 'junction');
  f.run('Remove-OgcUserData $roaming $local $tempRoot');
  assert.ok(!f.exists(profile + 'repos.json') && !f.exists(profile + 'branch-backups.json'));
  for (const name of protectedFiles) assert.equal(f.read(name), name);
  assert.ok(fs.lstatSync(f.file(profile + 'Cache/Cache_Data')).isSymbolicLink());
  assert.equal(git('-C', f.file(profile + 'Code Cache/js'), 'rev-parse', 'HEAD').toString(), git('-C', outside, 'rev-parse', 'HEAD').toString());
  git('-C', f.file(profile + 'GPUCache'), 'fsck', '--no-dangling');
});

test('skips a redirected profile root and a profile located inside a repository', windows, (t) => {
  const f = fixture(t);
  f.put('outside/settings.json');
  f.put('local/.git', 'gitdir: elsewhere');
  f.put(updater + 'installer.exe');
  fs.mkdirSync(f.file('roaming'));
  fs.symlinkSync(f.file('outside'), f.file(profile.slice(0, -1)), 'junction');
  f.run('Remove-OgcUserData $roaming $local $tempRoot');
  assert.equal(f.read('outside/settings.json'), 'outside/settings.json');
  assert.ok(f.exists(updater + 'installer.exe'));
});

test('preserves profile data while recovery is using its Windows installation lock', windows, (t) => {
  const f = fixture(t);
  f.put(profile + 'settings.json');
  f.put(recovery + 'windows-installer/install.guard');
  f.run(
    [
      "$lease = [IO.File]::Open((Join-Path $roaming 'Open-Git-Control-Recovery/windows-installer/install.guard'), 'Open', 'ReadWrite', 'ReadWrite')",
      "try { Remove-OgcUserData $roaming $local $tempRoot; throw 'Expected a sharing violation' } catch [IO.IOException] { } finally { $lease.Dispose() }",
    ].join('\n'),
  );
  assert.ok(f.exists(profile + 'settings.json'));
  f.run('Remove-OgcUserData $roaming $local $tempRoot');
  assert.ok(!f.exists(profile) && !f.exists(recovery));
});

test('removes only package files and rolls the operation back if a later file is busy', windows, (t) => {
  const f = fixture(t);
  const kept = ['program/my-project/code.txt', 'program/resources/personal.txt', 'program/locales/.git', 'program/locales/de.pak', 'outside/index'];
  for (const name of [...kept, 'program/app.exe', 'program/resources/app.asar']) f.put(name);
  fs.symlinkSync(f.file('outside'), f.file('program/junction'), 'junction');
  f.run(
    [
      "$locked = [IO.File]::Open((Join-Path $program 'resources/app.asar'), 'Open', 'Read', 'None')",
      "try { Remove-OgcProgram $program @('app.exe','resources/app.asar'); throw 'Expected a sharing violation' } catch [IO.IOException] { } finally { $locked.Dispose() }",
    ].join('\n'),
  );
  assert.equal(f.read('program/app.exe'), 'program/app.exe');
  assert.equal(f.read('program/resources/app.asar'), 'program/resources/app.asar');
  f.run("Remove-OgcProgram $program @('app.exe','resources/app.asar','locales/de.pak','junction/index')");
  for (const name of kept) assert.equal(f.read(name), name);
  assert.ok(!f.exists('program/app.exe') && !f.exists('program/resources/app.asar'));
  assert.deepEqual(fs.readdirSync(f.file('program')).sort(), ['junction', 'locales', 'my-project', 'resources']);
});

test('setup releases the install directory before calling an older uninstaller', windows, async (t) => {
  const { getMakeNsisPath } = require('app-builder-lib/out/toolsets/windows');
  const compiler = await getMakeNsisPath();
  const f = fixture(t);
  const hook = path.resolve(__dirname, '../../packaging/recovery.nsh');
  execFileSync(compiler.path, ['/V2', '/DPROJECT_DIR=' + f.file(''), '/DHOOK=' + hook, path.resolve(__dirname, '../fixtures/windows-update.nsi')], {
    env: { ...process.env, ...compiler.env },
    windowsHide: true,
  });
  fs.mkdirSync(f.file('program'));
  execFileSync(f.file('update.exe'), ['--updated'], { cwd: f.file('program'), windowsHide: true, timeout: 30000 });
  assert.ok(!f.exists('program'));
});

test('a busy install directory does not fail cleanup after the last program file is removed', windows, (t) => {
  const f = fixture(t);
  f.put('program/uninstall.exe', 'fixture');
  f.put('runner.exe', 'fixture');
  f.run(
    [
      '[Environment]::CurrentDirectory = $program',
      "Invoke-OgcProgramCleanup 'Finish' $program 'uninstall.exe' (Join-Path $env:OGC_TEST_ROOT 'runner.exe')",
    ].join('\n'),
  );
  assert.deepEqual(fs.readdirSync(f.file('program')), []);
});

test('Windows wizard defaults to removal, offers retention, and preserves data on cancellation and updates', windows, async (t) => {
  const { getMakeNsisPath, getNsisPluginsPath } = require('app-builder-lib/out/toolsets/windows');
  const { NsisScriptGenerator } = require('app-builder-lib/out/targets/nsis/nsisScriptGenerator');
  const [compiler, plugins] = await Promise.all([getMakeNsisPath(), getNsisPluginsPath()]);
  const f = fixture(t);
  const root = f.file('');
  const flags = new NsisScriptGenerator();
  flags.flags(['updated', 'keep-shortcuts', 'allusers', 'currentuser']);
  f.put('flags.nsh', flags.build());
  f.put('kit/program/app.exe');
  f.put('kit/uninstall.ps1', fs.readFileSync(cleanup));
  f.put('kit/UninstallDirectory.cs', fs.readFileSync(path.join(path.dirname(cleanup), 'UninstallDirectory.cs')));
  writeUninstallResources(f.file('kit/program'), f.file('kit'), { installerLanguages: ['en'] });
  // Embed a fixture-only entry point: the OS profile and Start Menu are never
  // passed to cleanup, including if any wizard switch behaves incorrectly.
  f.put('packaging/windows/UninstallDirectory.cs', '// fixture');
  f.put(
    'packaging/windows/uninstall.ps1',
    [
      'param($Mode, $InstallDirectory, $UninstallerName, $RunningUninstaller)',
      "$ErrorActionPreference = 'Stop'",
      'try {',
      "$kit = Join-Path $env:OGC_TEST_ROOT 'kit/uninstall.ps1'",
      "if ($Mode -eq 'Data') {",
      '  . $kit',
      '  Remove-OgcUserData (Join-Path $env:OGC_TEST_ROOT roaming) (Join-Path $env:OGC_TEST_ROOT local) (Join-Path $env:OGC_TEST_ROOT temp)',
      "} elseif ($Mode -in 'Program','Finish' -and $InstallDirectory -eq (Join-Path $env:OGC_TEST_ROOT program)) {",
      '  & $kit -Mode $Mode -InstallDirectory $InstallDirectory -UninstallerName $UninstallerName -RunningUninstaller $RunningUninstaller',
      "} else { throw 'Unexpected fixture invocation' }",
      "} catch { [IO.File]::WriteAllText((Join-Path $env:OGC_TEST_ROOT 'failure.txt'), ($_ | Out-String)); throw }",
    ].join('\n'),
  );

  const hook = path.resolve(__dirname, '../../packaging/recovery.nsh');
  const include = path.join(path.dirname(require.resolve('app-builder-lib/package.json')), 'templates/nsis/include');
  execFileSync(
    compiler.path,
    [
      '/V2',
      '/X!addincludedir "' + include + '"',
      '/X!addplugindir /x86-unicode "' + path.join(plugins, 'x86-unicode') + '"',
      '/DPROJECT_DIR=' + root,
      '/DBUILD_RESOURCES_DIR=' + f.file('kit'),
      '/DHOOK=' + hook,
      path.resolve(__dirname, '../fixtures/windows-uninstall.nsi'),
    ],
    { env: { ...process.env, ...compiler.env }, windowsHide: true },
  );

  for (const [choice, args, keep] of [
    ['silent', ['/S'], false],
    ['installed executable', ['/S'], false],
    ['default', [], false],
    ['keep', [], true],
    ['cancel', [], true],
    ['update', ['/S', '--updated'], true],
    ['reinstall', ['/S', '/KEEP_APP_DATA'], true],
    ['legacy', ['/S', '--delete-app-data'], false],
    ['legacy-update', ['/S', '/KEEP_APP_DATA', '--delete-app-data'], true],
  ]) {
    await t.test(choice, async () => {
      execFileSync(f.file('factory.exe'), [], { windowsHide: true });
      f.put('program/app.exe');
      f.put(profile + 'settings.json');
      f.put(profile + 'Repository-Backups/test.bundle');
      fs.rmSync(f.file('finished'), { force: true });
      fs.rmSync(f.file('failure.txt'), { force: true });
      fs.rmSync(f.file('choice-verified'), { force: true });
      fs.copyFileSync(f.file('program/fixture-uninstall.exe'), f.file('runner.exe'));
      const options = {
        env: { ...process.env, OGC_TEST_ROOT: root, OGC_TEST_CHECKBOX: require('../../src/locales/en/native.json').uninstall.keep },
        timeout: 30000,
        windowsHide: true,
        encoding: 'utf8',
      };
      const installed = choice === 'installed executable';
      const result = args.length
        ? spawnSync(
            installed ? f.file('program/fixture-uninstall.exe') : f.file('runner.exe'),
            installed ? args : [...args, '_?=' + f.file('program')],
            options,
          )
        : spawnSync(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.resolve(__dirname, '../fixtures/drive-uninstall.ps1'), choice],
            options,
          );
      if (result.error) throw result.error;
      // When launched from the installed path, NSIS starts a temporary copy.
      if (installed) {
        const deadline = Date.now() + 20000;
        while (!f.exists('finished') && !f.exists('failure.txt') && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
      }
      assert.equal(result.status, choice === 'cancel' ? 1 : 0, f.exists('failure.txt') ? f.read('failure.txt') : result.stderr);
      if (!args.length) assert.equal(f.read('choice-verified'), choice);
      assert.equal(f.exists('finished'), choice !== 'cancel');
      assert.equal(f.exists('program/fixture-uninstall.exe'), choice === 'cancel');
      assert.equal(f.exists('program/app.exe'), choice === 'cancel');
      assert.equal(f.exists(profile + 'settings.json'), keep);
      assert.equal(f.read(profile + 'Repository-Backups/test.bundle'), profile + 'Repository-Backups/test.bundle');
    });
  }
});
