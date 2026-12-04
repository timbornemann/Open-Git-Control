const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const cases = [
  { entry: 'toolbar', file: 'draft-toolbar.txt' },
  { entry: 'palette', file: 'draft-palette.txt' },
];

function prepareRepositoryNavigationFiles(repo) {
  for (const { file } of cases) fs.writeFileSync(path.join(repo, file), '');
}

/** Exercise both production entry points against the real editor, save IPC and Git working tree. */
async function verifyRepositoryNavigation(contents, repo, until, clickButton) {
  const read = (source) => contents.executeJavaScript(source);
  const exists = (selector) => read(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
  const click = (selector) => read(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const editor = '.file-viewer .cm-content[contenteditable=true]';
  const prompt = '[role=dialog][aria-label="Unsaved changes"]';
  const target = '.remote-configuration';
  const key = (keyCode, modifiers) => {
    contents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
    contents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
  };
  await read(`(() => {
    const mounted = new Set();
    const observer = new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.matches('.remote-configuration')) mounted.add(node);
        for (const view of node.querySelectorAll('.remote-configuration')) mounted.add(view);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    window.navigationTest = { visits: () => mounted.size, stop: () => observer.disconnect() };
  })()`);
  try {
    let visits = 0;
    for (const { entry, file } of cases) {
      const filePath = path.join(repo, file);
      const dirty = `.file-viewer[data-path="${file}"][data-dirty=true]`;
      await click('[data-tutorial=open-files]');
      const row = `[data-file-path="${file}"]`;
      await until(() => exists(row), 'Working directory file');
      await click(row);
      await until(() => exists(editor), 'Editable file');
      const saved = fs.readFileSync(filePath, 'utf8');
      const draft = `Unsaved changes from the ${entry}`;
      await read(`document.querySelector(${JSON.stringify(editor)}).focus()`);
      await contents.insertText(draft);
      await until(() => exists(dirty), 'Dirty file before navigation');
      assert.equal(await read(`document.querySelector(${JSON.stringify(editor)}).textContent`), draft);
      for (const decision of ['cancel', 'secondary']) {
        if (entry === 'toolbar') {
          await click('[aria-label="More actions"]');
          await clickButton('.topbar-dropdown', 'Remote configuration');
        } else {
          key('P', ['control', 'shift']);
          await until(() => exists('.cmd-palette-list'), 'Command palette');
          await clickButton('.cmd-palette-list', 'Remote configuration');
        }
        await until(async () => (await exists(prompt)) || (await exists(target)), `Navigation decision from ${entry}`);
        assert.ok(await exists(prompt), `The ${entry} must ask about the dirty editor before navigating.`);
        assert.equal(await read('window.navigationTest.visits()'), visits);
        await click(`${prompt} [data-dialog-action="${decision}"]`);
        await until(async () => !(await exists(prompt)), 'Navigation decision handled');
        if (decision === 'cancel') {
          assert.ok(await exists(dirty));
          assert.equal(await read(`document.querySelector(${JSON.stringify(editor)}).textContent`), draft);
          assert.equal(fs.readFileSync(filePath, 'utf8'), saved);
          assert.equal(await read('window.navigationTest.visits()'), visits);
        } else {
          await until(() => exists(target), 'Remote configuration after saving');
          assert.equal(fs.readFileSync(filePath, 'utf8'), draft);
          assert.equal(await read('window.navigationTest.visits()'), ++visits);
          await clickButton('[data-tutorial=primary]', 'Back to repository');
          await until(async () => !(await exists(target)), 'Return to repository');
        }
      }
    }
    await click('[data-tutorial=open-staging]');
  } finally {
    await read('window.navigationTest.stop(); delete window.navigationTest');
    prepareRepositoryNavigationFiles(repo);
  }
}

module.exports = { prepareRepositoryNavigationFiles, verifyRepositoryNavigation };
