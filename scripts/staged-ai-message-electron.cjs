const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');

/** Run after the first real staging action, with one index entry and hundreds of unstaged edits. */
async function verifyStagedAiMessage(contents, repo, until, clickButton, fill) {
  const git = (...args) => execFileSync('git', args, { cwd: repo, windowsHide: true, encoding: 'utf8' });
  const read = (source) => contents.executeJavaScript(source);
  const names = git('diff', '--cached', '--name-only', '-z').split('\0').filter(Boolean);
  assert.equal(names.length, 1);
  const file = path.join(repo, names[0]);
  const original = await fs.readFile(file, 'utf8');
  const worktree = original + 'unstaged-only-marker\n';
  const entries = git('ls-files', '--stage', '-z');
  const refs = git('show-ref', '--head');
  const previous = await read('window.electronAPI.settings.getSettings()');
  const setSettings = (values) => read('window.electronAPI.settings.setSettings(' + JSON.stringify(values) + ')');
  let savedSettings;
  const calls = [];
  const server = http.createServer(async (req, res) => {
    if (req.url !== '/api/chat') {
      res.writeHead(404).end();
      return;
    }
    let body = '';
    for await (const chunk of req) body += chunk;
    const request = JSON.parse(body);
    calls.push(request);
    const hasNotes = Boolean(JSON.parse(request.messages[1].content).notes);
    res.setHeader('Content-Type', 'application/json');
    const message = { title: 'fix(staging): ' + (hasNotes ? 'behebe den Indexfehler' : 'prüfe den Index'), description: hasNotes ? 'Behebt #42.' : '' };
    res.end(JSON.stringify({ message: { content: JSON.stringify(message) } }));
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  try {
    await fs.writeFile(file, worktree);
    const config = {
      aiProvider: 'ollama',
      ollamaModel: 'staged-message-fixture',
      ollamaBaseUrl: 'http://127.0.0.1:' + server.address().port,
      aiCommitMessageLanguage: 'de',
      aiCommitMessageStyle: 'conventional',
    };
    savedSettings = Object.fromEntries(Object.keys(config).map((key) => [key, previous[key]]));
    await setSettings(config);
    for (const hint of ['', 'Fixes #42']) {
      const before = calls.length;
      await clickButton('.staging-commit-actions', 'AI message');
      assert.equal(await read("document.querySelector('[data-dialog-action=confirm]').disabled"), true);
      if (hint) await fill('[data-dialog-field=notes] textarea', hint);
      await clickButton('.dialog-footer', 'From staged changes');
      const subject = hint ? 'behebe den Indexfehler' : 'prüfe den Index';
      await until(async () => (await read("document.querySelector('[data-tutorial=commit-message]')?.value")) === subject, 'Staged message in the commit form');
      assert.equal(await read("document.querySelector('[data-tutorial=commit-description]').value"), hint ? 'Behebt #42.' : '');
      assert.equal(calls.length, before + 1);
      const request = calls[before];
      assert.equal(request.model, config.ollamaModel);
      assert.match(request.messages[0].content, /Language: German/);
      assert.match(request.messages[0].content, /Style: Conventional Commits/);
      const input = JSON.parse(request.messages[1].content);
      assert.equal(input.notes, hint);
      assert.deepEqual([...new Set(input.sections.map((s) => s.path))], ['a/' + names[0] + ' b/' + names[0]]);
      assert.match(request.messages[1].content, /\+modified/);
      assert.doesNotMatch(request.messages[1].content, /unstaged-only-marker/);
    }
    assert.equal(git('ls-files', '--stage', '-z'), entries);
    assert.equal(git('show-ref', '--head'), refs);
    assert.equal(await fs.readFile(file, 'utf8'), worktree);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await fs.writeFile(file, original);
    if (savedSettings) await setSettings(savedSettings);
  }
}

module.exports = { verifyStagedAiMessage };
