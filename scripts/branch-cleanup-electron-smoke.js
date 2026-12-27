const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

/** Exercise the real sidebar, preload, main-process plan and confirmation against the isolated smoke-test repository. */
async function verifyBranchCleanup(window, profile, applicationPath, captureReadyPage) {
  const { GitRunner } = require(path.join(applicationPath, 'dist-electron/electron/git/GitRunner.js'));
  const git = new GitRunner();
  // Bootstrap canonicalizes the active root; IPC requests must use that same path.
  const repo = fs.realpathSync.native(path.join(profile, 'repository'));
  const branch = `cleanup-smoke-${process.pid}`;
  const manualBranch = `${branch}-manual`;
  await git.run(repo, ['branch', branch]);
  const head = (await git.run(repo, ['rev-parse', 'HEAD'])).trim();
  const manualOid = (
    await git.run(repo, [
      '-c',
      'user.name=Cleanup smoke test',
      '-c',
      'user.email=cleanup@example.invalid',
      'commit-tree',
      `${head}^{tree}`,
      '-p',
      head,
      '-m',
      'Unmerged cleanup smoke test work',
    ])
  ).trim();
  await git.run(repo, ['branch', manualBranch, manualOid]);
  const waitFor = async (expression) => {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      if (await window.webContents.executeJavaScript(expression)) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const details = await window.webContents.executeJavaScript(
      'document.querySelector(".branch-cleanup-dialog")?.textContent || document.body.textContent.slice(-1200)',
    );
    throw new Error('Native branch cleanup did not reach its expected state: ' + details);
  };
  const preferences = await window.webContents.executeJavaScript(`window.electronAPI.git.getBranchCleanupPreferences(${JSON.stringify(repo)})`);
  assert.ok(preferences.success && preferences.data.protectedPatterns.includes('main'), `Cleanup preferences failed: ${JSON.stringify(preferences)}`);
  const run = (script) => window.webContents.executeJavaScript(script);
  const click = (selector) => run(`(document.querySelector(${JSON.stringify(selector)}).click(), true)`);
  const primary = '[data-dialog-action=confirm]';
  const open = async () => {
    await waitFor(`Boolean(document.querySelector('button[aria-label="Branch actions"]'))`);
    await click('button[aria-label="Branch actions"]');
    await waitFor('Boolean(document.querySelector(".sidebar-actions-menu [data-sidebar-action=cleanup]"))');
    assert.ok(await run('!document.querySelector(".branch-cleanup-dialog")'), 'Opening the menu must not start cleanup.');
    await click('[data-sidebar-action=cleanup]');
    await waitFor('Boolean(document.querySelector(".branch-cleanup-candidate")) && !document.querySelector(".branch-cleanup-progress")');
  };
  const confirmTwo = async () => {
    await click(primary);
    await waitFor('Boolean(document.querySelector(".branch-cleanup-force-confirm input"))');
    assert.ok(await run('document.querySelector("[data-dialog-action=confirm]").disabled'));
    await run(`(() => {
      const input = document.querySelector('.branch-cleanup-force-confirm input');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '2');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await waitFor('!document.querySelector("[data-dialog-action=confirm]").disabled');
    await click(primary);
    await waitFor('document.querySelectorAll(".branch-cleanup-results .deleted").length === 2');
    await click(primary);
    await waitFor('!document.querySelector(".branch-cleanup-dialog")');
  };
  await open();
  const selected = await window.webContents.executeJavaScript(`(() => {
    const rows = [...document.querySelectorAll('.branch-cleanup-candidate')];
    const candidate = rows.find(row => row.querySelector('strong').textContent === ${JSON.stringify(branch)});
    const manual = rows.find(row => row.querySelector('strong').textContent === ${JSON.stringify(manualBranch)});
    const main = rows.find(row => row.querySelector('strong').textContent === 'main');
    return Boolean(candidate?.querySelector('input').checked && main?.querySelector('input').disabled &&
      manual && !manual.querySelector('input').checked && !manual.querySelector('input').disabled &&
      manual.closest('section').querySelector('h3').textContent.includes('manual review'));
  })()`);
  assert.ok(selected, 'Merged work is preselected, unmerged work allows manual selection and main is blocked.');
  const screenshotDirectory = process.env.OGC_STARTUP_TEST_SCREENSHOT_DIR;
  if (screenshotDirectory) {
    assert.ok(path.isAbsolute(screenshotDirectory));
    fs.mkdirSync(screenshotDirectory, { recursive: true });
    fs.writeFileSync(path.join(screenshotDirectory, 'branch-cleanup.png'), (await captureReadyPage(window)).toPNG());
  }
  assert.ok((await git.run(repo, ['for-each-ref', '--format=%(refname)', `refs/heads/${branch}`])).trim(), 'Inspection must leave the branch intact.');
  await window.webContents.executeJavaScript(`(() => {
    const manual = [...document.querySelectorAll('.branch-cleanup-candidate')].find(row => row.querySelector('strong').textContent === ${JSON.stringify(manualBranch)});
    manual.querySelector('input').click();
    return true;
  })()`);
  await waitFor('document.querySelector(".dialog-footer .dialog-btn-danger")?.textContent === "Review selection …"');
  const safeChoice = `[data-cleanup-kind=local][data-cleanup-name="${branch}"] input`;
  assert.ok(await run(`!document.querySelector(${JSON.stringify(safeChoice)}).checked`), 'The extended selection must not inherit the ordinary defaults.');
  await click(safeChoice);
  await confirmTwo();
  assert.equal((await git.run(repo, ['for-each-ref', '--format=%(refname)', `refs/heads/${branch}`])).trim(), '');
  assert.equal((await git.run(repo, ['for-each-ref', '--format=%(refname)', `refs/heads/${manualBranch}`])).trim(), '');
  // Only hosting metadata is supplied by the fixture. The Git transport and the complete Electron path are real.
  const server = path.join(profile, 'cleanup-server.git');
  await git.run(repo, ['init', '--bare', '--initial-branch=main', server]);
  await git.run(repo, ['remote', 'add', 'cleanup-smoke', server]);
  await git.run(repo, ['push', 'cleanup-smoke', 'main', 'main:refs/heads/master', `${manualOid}:refs/heads/experiment`]);
  const hosting = require(path.join(applicationPath, 'dist-electron/electron/hosting/BranchCleanupHosting.js'));
  const originalMetadata = hosting.cleanupHostingMetadata;
  hosting.cleanupHostingMetadata = async (service, endpoint, signal, includeMergedRequests) => {
    if (path.resolve(endpoint.url) !== server) return originalMetadata(service, endpoint, signal, includeMergedRequests);
    const refs = await git.run(server, ['for-each-ref', '--format=%(refname:strip=2)%09%(objectname)', 'refs/heads/']);
    return {
      repository: { connectionId: 'smoke', repositoryId: 'fixture', fullPath: 'smoke/fixture' },
      defaultBranch: 'main',
      complete: true,
      openRequests: [],
      mergedRequests: [],
      branches: refs
        .trim()
        .split(/\r?\n/)
        .map((line) => {
          const [name, oid] = line.split('\t');
          return { name, oid, protected: name === 'main' };
        }),
    };
  };
  try {
    await open();
    await click('[data-cleanup-scope=server]');
    assert.ok(await run('!document.querySelector(".branch-cleanup-candidate input:checked")'));
    const selectAll = '[data-cleanup-select-all=server]';
    await click(selectAll);
    await waitFor('document.querySelectorAll("[data-cleanup-kind=server] input:checked").length === 2');
    assert.ok(await run('!document.querySelector("[data-cleanup-kind=server][data-cleanup-name=main] input").checked'));
    await click(selectAll);
    await waitFor('!document.querySelector(".branch-cleanup-candidate input:checked")');
    await click(selectAll);
    await waitFor('document.querySelectorAll("[data-cleanup-kind=server] input:checked").length === 2');
    await confirmTwo();
    assert.equal((await git.run(server, ['for-each-ref', '--format=%(refname)', 'refs/heads/'])).trim(), 'refs/heads/main');
    assert.equal((await git.run(repo, ['rev-parse', 'HEAD'])).trim(), head);
  } finally {
    hosting.cleanupHostingMetadata = originalMetadata;
    await git.run(repo, ['remote', 'remove', 'cleanup-smoke']);
  }
  console.log('Native branch cleanup confirmed separate local and remote selections against real Git refs.');
}

module.exports = { verifyBranchCleanup };
