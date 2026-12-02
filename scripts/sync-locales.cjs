const fs = require('node:fs');
const path = require('node:path');
const { visit } = require('jsonc-parser');
const { desktopValue, recoveryLaunchers } = require('../packaging/recovery-launchers.cjs');
const { checkMessageKeys } = require('./check-message-keys.cjs');

const root = path.join(__dirname, '../src/locales');
const target = path.join(__dirname, '../src/shared/localization');
const checkOnly = process.argv.includes('--check');

function readJson(file) {
  const source = fs.readFileSync(file, 'utf8');
  const value = JSON.parse(source);
  const scopes = [];
  visit(source, {
    onObjectBegin: () => scopes.push(new Set()),
    onObjectProperty(name, offset) {
      const keys = scopes.at(-1);
      if (keys.has(name)) throw new Error(file + ': duplicate key ' + name + ' at offset ' + offset);
      keys.add(name);
    },
    onObjectEnd: () => scopes.pop(),
  });
  return value;
}

// Flatten the tree for diagnostics. A translator can reorder named variables.
function placeholders(value, file, key) {
  if (!value.trim()) throw new Error(file + ': empty translation at ' + key);
  return Array.from(value.matchAll(/\{([a-zA-Z0-9_.-]+)\}/g), (match) => match[1]);
}

function pluralVariables(form, file, key, variables) {
  if (typeof form === 'string') {
    for (const name of placeholders(form, file, key)) variables.add(name);
    return;
  }
  if (!form || typeof form.$plural !== 'string' || !/^\w+$/.test(form.$plural) || !Object.hasOwn(form, 'other'))
    throw new Error(file + ': invalid plural at ' + key);
  variables.add(form.$plural);
  for (const [category, child] of Object.entries(form)) {
    if (category === '$plural') continue;
    if (!['zero', 'one', 'two', 'few', 'many', 'other'].includes(category)) throw new Error(file + ': invalid plural category ' + category + ' at ' + key);
    pluralVariables(child, file, key + '.' + category, variables);
  }
}

function signature(value, file, key = '', result = new Map()) {
  if (typeof value === 'string') {
    const variables = [...new Set(placeholders(value, file, key))].sort();
    result.set(key, 'text ' + variables.join(' '));
  } else if (value && typeof value === 'object' && Object.hasOwn(value, '$plural')) {
    const variables = new Set();
    pluralVariables(value, file, key, variables);
    result.set(key, 'plural ' + [...variables].sort().join(' '));
  } else if (value && typeof value === 'object') {
    result.set(key, Array.isArray(value) ? 'list' : 'group');
    for (const [part, child] of Object.entries(value)) {
      if (!part || part.includes('.')) throw new Error(file + ': invalid key segment ' + JSON.stringify(part));
      signature(child, file, key ? key + '.' + part : part, result);
    }
  } else throw new Error(file + ': expected text at ' + key);
  return result;
}

function checkCatalog(file, expected) {
  const actual = signature(readJson(file), file);
  for (const [key, spec] of expected) {
    if (actual.get(key) !== spec) throw new Error(file + ': ' + key + ' expected ' + spec + ', got ' + (actual.get(key) ?? 'missing key'));
  }
  for (const key of actual.keys()) if (!expected.has(key)) throw new Error(file + ': unexpected key ' + key);
}

function syncApplicationDescription(languages) {
  const file = path.join(__dirname, '../package.json');
  const manifest = readJson(file);
  const original = JSON.stringify(manifest);
  const linux = manifest.build.linux;
  const entry = linux.desktop?.entry ?? {};
  // Keep the English package description and desktop translations in sync with the catalogs.
  const metadata = Object.fromEntries(Object.entries(entry).filter(([key]) => !/^Comment\[.+\]$/.test(key)));
  for (const language of languages) {
    const { applicationDescription } = readJson(path.join(root, language, 'common.json'));
    if (language === 'en') manifest.description = applicationDescription;
    else metadata['Comment[' + language.replaceAll('-', '_') + ']'] = desktopValue(applicationDescription);
  }
  linux.desktop = { ...linux.desktop, entry: metadata };
  if (original === JSON.stringify(manifest)) return;
  if (checkOnly) throw new Error('Package descriptions are out of date. Run npm run i18n:generate.');
  fs.writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n');
}

function syncLocales() {
  const registry = readJson(path.join(root, 'languages.json'));
  const languages = Object.keys(registry);
  if (!languages.includes('en')) throw new Error('The default English catalog is required.');
  const domains = fs.readdirSync(path.join(root, 'en')).sort();
  const sourceCatalogs = {};
  for (const language of languages) {
    if (!/^[a-z]{2,3}(?:-[a-zA-Z0-9]+)*$/.test(language) || !registry[language].name || !Intl.getCanonicalLocales(registry[language].locale).length)
      throw new Error('Invalid language metadata for ' + language);
    if (JSON.stringify(fs.readdirSync(path.join(root, language)).sort()) !== JSON.stringify(domains))
      throw new Error(language + ': expected catalog files ' + domains.join(', '));
  }
  for (const file of domains) {
    const domain = path.basename(file, '.json');
    if (!/^[a-z][a-zA-Z]*\.json$/.test(file)) throw new Error('Invalid catalog filename ' + file);
    const reference = path.join(root, 'en', file);
    sourceCatalogs[domain] = readJson(reference);
    const expected = signature(sourceCatalogs[domain], reference);
    for (const language of languages.filter((code) => code !== 'en')) checkCatalog(path.join(root, language, file), expected);
    if (domain === 'recovery') continue; // Embedded by the standalone Rust application.
    const binding = (language) => language.replaceAll('-', '_') + 'Catalog';
    const imports = languages.map((language) => 'import ' + binding(language) + " from '../../locales/" + language + '/' + file + "';");
    const entries = languages.map((language) => '  ' + (/^[a-z]+$/.test(language) ? language : "'" + language + "'") + ': ' + binding(language) + ',');
    const source = [
      '// Generated by npm run i18n:generate from src/locales/languages.json.',
      ...imports,
      '',
      'export const ' + domain + 'Catalogs = {',
      ...entries,
      '};',
      '',
    ].join('\n');
    const output = path.join(target, domain + 'Catalogs.ts');
    if (fs.existsSync(output) && fs.readFileSync(output, 'utf8').replace(/\r\n/g, '\n') === source) continue;
    if (checkOnly) throw new Error('Catalog imports are out of date. Run npm run i18n:generate.');
    fs.mkdirSync(target, { recursive: true });
    fs.writeFileSync(output, source);
  }
  syncApplicationDescription(languages);
  const recovery = Object.fromEntries(languages.map((code) => [code, readJson(path.join(root, code, 'recovery.json'))]));
  for (const [filename, source] of Object.entries(recoveryLaunchers(registry, recovery))) {
    const output = path.join(__dirname, '../packaging', filename);
    if (fs.existsSync(output) && fs.readFileSync(output, 'utf8').replace(/\r\n/g, '\n') === source) continue;
    if (checkOnly) throw new Error(filename + ' is out of date. Run npm run i18n:generate.');
    fs.writeFileSync(output, source);
  }
  if (checkOnly)
    checkMessageKeys(
      path.join(__dirname, '..'),
      sourceCatalogs,
      languages.flatMap((code) => [code, registry[code].locale]),
    );
  console.log('Verified ' + domains.length + ' catalogs per language (' + languages.join(', ') + ').');
}
if (require.main === module) syncLocales();
module.exports = { signature };
