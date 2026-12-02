const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function requiredVariables(value, names = new Set()) {
  if (typeof value === 'string') {
    for (const match of value.matchAll(/\{([a-zA-Z0-9_.-]+)\}/g)) names.add(match[1]);
  } else if (value?.$plural) {
    names.add(value.$plural);
    for (const [form, text] of Object.entries(value)) if (form !== '$plural') requiredVariables(text, names);
  }
  return names;
}

// Computed keys are exercised by their feature tests. Report literal key typos
// at the caller, including translations forwarded through hooks and IPC helpers.
function checkMessageKeys(root, catalog) {
  const issues = [];
  function inspect(file) {
    const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    function report(node, message) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart());
      issues.push(path.relative(root, file) + ':' + (line + 1) + ': ' + message);
    }
    function visit(node) {
      if (ts.isCallExpression(node)) {
        const name = ts.isIdentifier(node.expression) ? node.expression.text : ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text : '';
        const keyIndex = ['nativeText', 'translateFromCatalog', 'expectedUiText'].includes(name) ? 1 : 0;
        const keyArg = node.arguments[keyIndex];
        if (name === 'tr' && node.arguments.length === 2) report(node, 'Use a catalog key for this text pair.');
        if (['t', 'translateFromCatalog', 'nativeText', 'nativeMessage', 'expectedUiText'].includes(name) && keyArg && ts.isStringLiteralLike(keyArg)) {
          const native = name === 'nativeText' || name === 'nativeMessage';
          const tutorialUi = name === 'expectedUiText' && node.arguments[0]?.text === 'ui';
          const key = (native ? 'native.' : tutorialUi ? 'ui.' : '') + keyArg.text;
          const value = key.split('.').reduce((group, part) => (group && Object.hasOwn(group, part) ? group[part] : undefined), catalog);
          if (typeof value !== 'string' && !value?.$plural) report(node, 'Unknown translation key ' + key);
          else {
            const args = node.arguments[keyIndex + 1];
            if (!args || (ts.isObjectLiteralExpression(args) && args.properties.every((p) => p.name && !ts.isComputedPropertyName(p.name)))) {
              const supplied = new Set(args?.properties.map((p) => p.name.text));
              const expected = requiredVariables(value);
              for (const variable of expected) if (!supplied.has(variable)) report(node, key + ' needs {' + variable + '}');
              for (const variable of supplied) if (!expected.has(variable)) report(node, key + ' has unused {' + variable + '}');
            }
          }
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!['__tests__', 'generated'].includes(entry.name)) walk(file);
      } else if (/\.(ts|tsx)$/.test(file) && !/\.(test|d)\.tsx?$/.test(file)) inspect(file);
    }
  }
  walk(path.join(root, 'src'));
  walk(path.join(root, 'electron'));
  if (issues.length) throw new Error(issues.join('\n'));
}
module.exports = { checkMessageKeys };
