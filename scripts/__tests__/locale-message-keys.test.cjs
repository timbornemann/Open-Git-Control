const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { checkMessageKeys } = require('../check-message-keys.cjs');

const { signature } = require('../sync-locales.cjs');

test('rejects empty translations in labels, lists and individual plural forms', () => {
  for (const [value, key] of [
    [{ title: '  ' }, 'title'],
    [{ lines: ['first', ''] }, 'lines.1'],
    [{ matches: { $plural: 'count', one: '\n', other: '{count} matches' } }, 'matches.one'],
  ]) {
    assert.throws(() => signature(value, 'catalog'), { message: 'catalog: empty translation at ' + key });
  }
});

test('checks visible JSX, including conditional fallbacks, and parameters of localized errors', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ogc-catalog-check-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'src'));
  fs.mkdirSync(path.join(root, 'electron'));
  const check = (code) => {
    fs.writeFileSync(path.join(root, 'src', 'test-view.tsx'), code);
    checkMessageKeys(
      root,
      {
        ui: { ready: 'Ready', account: 'Account {user} on {host}' },
        native: { invalid: 'Invalid {name}' },
        tutorial: { sample: { step: 'Open {file}.' }, interface: { next: 'Next' } },
        practice: { messages: { missing: 'Missing {file}.' } },
      },
      ['en', 'de', 'fr', 'fr-FR'],
    );
  };
  assert.throws(() => check('<button>Save changes</button>'), /Move the visible text.*Save changes/);
  assert.throws(() => check('<button title={busy ? t("ui.ready") : "Try again"} />'), /visible text.*Try again/);
  assert.throws(() => check('throw new NativeMessageError("invalid")'), /needs \{name\}/);
  assert.throws(() => check('callbacks.onError?.(result.error || "Unavailable")'), /visible text.*Unavailable/);
  assert.throws(() => check('throw new Error(result.error ?? "Choose a file")'), /visible text.*Choose a file/);
  assert.throws(() => check('<RichMessage messageKey="ui.account" values={{ user: name }} />'), /needs \{host\}/);
  assert.throws(() => check('<button>&#x4f;&#x4b;</button>'), /visible text.*OK/);
  assert.throws(() => check('<button title="&Ouml;ffnen" />'), /visible text.*Öffnen/);
  assert.doesNotThrow(() => check('<span>&nbsp;&rarr;</span>'));
  assert.throws(() => check('<Table headings={[t("ui.ready"), "Contributors"]} />'), /visible text.*Contributors/);
  assert.throws(() => check('<Widget ariaLabel="Sort" />'), /visible text.*Sort/);
  assert.throws(() => check('node.setAttribute("aria-valuetext", "Ready")'), /visible text.*Ready/);
  assert.throws(() => check('node.title = "Retry"'), /visible text.*Retry/);
  assert.throws(() => check('setToast({ msg: "Done" })'), /visible text.*Done/);
  assert.throws(() => check('setError("retry")'), /visible text.*retry/);
  assert.throws(() => check('<span>{`${busy ? "Wait" : t("ui.ready")}`}</span>'), /visible text.*Wait/);
  assert.throws(() => check('t(busy ? "ui.missing" : "ui.ready")'), /Unknown translation key ui.missing/);
  assert.throws(() => check('state.runGitCommand(args, t("ui.ready"), "Pushing")'), /visible text.*Pushing/);
  assert.throws(() => check('gitClient.buildStashPushArgs("Quick stash")'), /visible text.*Quick stash/);
  assert.doesNotThrow(() => check('gitClient.runGitCommand("status", "--branch")'));
  assert.doesNotThrow(() => check('node.setAttribute("role", "dialog")'));
  assert.doesNotThrow(() => check('<RichMessage messageKey="ui.account" values={{ user: <strong>{name}</strong>, host }} />'));
  assert.doesNotThrow(() => check('<button title={t("ui.ready")}>GitHub</button>'));
  assert.doesNotThrow(() => check('throw new NativeMessageError("invalid", { name: field })'));
  assert.throws(() => check('const caption = settings.language === "fr" ? "Fermer" : "Close"'), /inline language choice/);
  assert.throws(() => check('const caption = locale === "fr-FR" ? "Fermer" : "Close"'), /inline language choice/);
  assert.throws(() => check('const caption = locale.startsWith("fr") ? "Fermer" : "Close"'), /inline language choice/);
  assert.throws(() => check('const caption = { en: "Save", fr: "Enregistrer" }[language]'), /inline language map/);
  assert.throws(() => check('if ("fr" === locale) { return "Fermer"; }'), /inline language choice/);
  assert.throws(() => check('switch (settings.language) { case "fr": return "Fermer"; }'), /inline language choice/);
  assert.doesNotThrow(() => check('const locales = { de: "de-DE", en: "en-US" };'));
  assert.throws(() => check('catalogMessageAliases({ "ui.ready": "ui.missing" })'), /Unknown translation key ui.missing/);
  assert.doesNotThrow(() => check('const value = language === "fr" ? t("ui.ready") : t("ui.ready")'));
  assert.throws(() => check('lessonText("sample", "step")'), /tutorial.sample.step needs \{file\}/);
  assert.throws(() => check('practiceText("missing", language, { path })'), /practice.messages.missing needs \{file\}/);
  assert.throws(() => check('tutorialUiText(language, "previous")'), /Unknown translation key tutorial.interface.previous/);
  assert.doesNotThrow(() => check('lessonText("sample", "step", { file }); practiceText("missing", language, { file }); tutorialUiText(language, "next")'));
});
