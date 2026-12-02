const { lcid } = require('app-builder-lib/out/util/langs');

const desktopValue = (text) => text.replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replaceAll('\r', '\\r').replaceAll('\t', '\\t');
const resourceString = (text) => '"' + text.replaceAll('\\', '\\\\').replaceAll('"', '""').replaceAll('\n', '\\n').replaceAll('\r', '\\r') + '"';

// Windows Explorer reads the localized labels from the helper's string table.
// Keeping the .lnk filenames stable preserves upgrades, pinned links and uninstall.
function recoveryLaunchers(registry, catalogs) {
  const desktop = ['[Desktop Entry]', 'Type=Application'];
  const windows = ['// Generated from src/locales. Windows shell display names for the existing shortcuts.', '#pragma code_page(65001)'];
  for (const [field, key] of [
    ['Name', 'appTitle'],
    ['Comment', 'shortcutDescription'],
  ]) {
    desktop.push(field + '=' + desktopValue(catalogs.en[key]));
    for (const code of Object.keys(registry))
      if (code !== 'en') desktop.push(field + '[' + code.replaceAll('-', '_') + ']=' + desktopValue(catalogs[code][key]));
  }
  desktop.push(
    'Exec=/opt/Open-Git-Control/resources/recovery/open-git-control-recovery --installation /opt/Open-Git-Control',
    'Terminal=false',
    'Categories=Development;',
    'Icon=open-git-control',
    '',
  );
  const resources = new Map([[0, catalogs.en]]);
  for (const [code, { locale }] of Object.entries(registry)) {
    const id = lcid[locale.replaceAll('-', '_')];
    if (id) resources.set(Number(id), catalogs[code]);
  }
  for (const [id, messages] of resources) {
    windows.push(
      'LANGUAGE ' + (id & 0x3ff) + ', ' + (id >> 10),
      'STRINGTABLE',
      'BEGIN',
      '  601 ' + resourceString(messages.appTitle),
      '  602 ' + resourceString(messages.installedShortcut),
      'END',
      '',
    );
  }
  return { 'recovery.desktop': desktop.join('\n'), 'recovery-names.rc': windows.join('\n') };
}

module.exports = { desktopValue, recoveryLaunchers };
