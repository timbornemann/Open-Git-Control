const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { checkMessageKeys } = require('../check-message-keys.cjs');

test('checks visible JSX, including conditional fallbacks, and parameters of localized errors', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ogc-catalog-check-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'src'));
  fs.mkdirSync(path.join(root, 'electron'));
  const check = (code) => {
    fs.writeFileSync(path.join(root, 'src', 'test-view.tsx'), code);
    checkMessageKeys(root, { ui: { ready: 'Ready', account: 'Account {user} on {host}' }, native: { invalid: 'Invalid {name}' } });
  };
  assert.throws(() => check('<button>Save changes</button>'), /Move the visible text.*Save changes/);
  assert.throws(() => check('<button title={busy ? t("ui.ready") : "Try again"} />'), /visible text.*Try again/);
  assert.throws(() => check('throw new NativeMessageError("invalid")'), /needs \{name\}/);
  assert.throws(() => check('callbacks.onError?.(result.error || "Unavailable")'), /visible text.*Unavailable/);
  assert.throws(() => check('throw new Error(result.error ?? "Choose a file")'), /visible text.*Choose a file/);
  assert.throws(() => check('<RichMessage messageKey="ui.account" values={{ user: name }} />'), /needs \{host\}/);
  assert.doesNotThrow(() => check('<RichMessage messageKey="ui.account" values={{ user: <strong>{name}</strong>, host }} />'));
  assert.doesNotThrow(() => check('<button title={t("ui.ready")}>GitHub</button>'));
  assert.doesNotThrow(() => check('throw new NativeMessageError("invalid", { name: field })'));
});
