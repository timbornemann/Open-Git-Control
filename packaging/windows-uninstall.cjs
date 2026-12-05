const fs = require('node:fs');
const path = require('node:path');
const { LangConfigurator } = require('app-builder-lib/out/targets/nsis/nsisLang');
const { lcid } = require('app-builder-lib/out/util/langs');
const languages = require('../src/locales/languages.json');

// Embed the package inventory in the uninstaller. An installed file must never
// be able to supply additional deletion targets.
function writeUninstallResources(appDir, buildDir, nsisOptions) {
  const files = new Set(['resources/app-update.yml', 'resources/elevate.exe']);
  function collect(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) collect(file);
      else if (entry.isFile()) files.add(path.relative(appDir, file).split(path.sep).join('/'));
    }
  }
  collect(appDir);
  fs.writeFileSync(path.join(buildDir, 'uninstall-files.json'), JSON.stringify([...files].sort()));

  const catalogs = Object.fromEntries(Object.keys(languages).map((code) => [code, require('../src/locales/' + code + '/native.json').uninstall]));
  const strings = [];
  for (const locale of new LangConfigurator(nsisOptions).langs) {
    const tag = locale.replaceAll('_', '-');
    const code = Object.keys(languages).find((key) => languages[key].locale === tag) ?? tag.split('-')[0];
    for (const [key, value] of Object.entries(catalogs[code] ?? catalogs.en)) {
      const escaped = value.replaceAll('$', '$$$$').replaceAll('"', '$\\"').replaceAll('\n', '$\\r$\\n');
      strings.push('LangString ogc_' + key + ' ' + lcid[locale] + ' "' + escaped + '"');
    }
  }
  fs.writeFileSync(path.join(buildDir, 'uninstall-messages.nsh'), '\uFEFF' + strings.join('\n') + '\n');
}

module.exports = { writeUninstallResources };
