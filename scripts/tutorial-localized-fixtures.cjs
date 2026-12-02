// Native practice tests read the same translated sample files as the renderer.
const german = require('../src/locales/de/practice.json').files;
const english = require('../src/locales/en/practice.json').files;
const fixed = {
  'editor-tools': require('../src/tutorial/fixtures/editor-tools.json'),
  'structured-files': require('../src/tutorial/fixtures/structured-files.json'),
  'markup-files': require('../src/tutorial/fixtures/markup-files.json'),
};
module.exports = (group) => {
  if (Object.hasOwn(fixed, group)) return Object.fromEntries(Object.entries(fixed[group]).map(([key, text]) => [key, [text, text]]));
  return Object.fromEntries(Object.entries(german[group]).map(([key, text]) => [key, [text, english[group][key]]]));
};
