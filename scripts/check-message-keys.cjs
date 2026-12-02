const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Brand names, notation and editor examples that are displayed verbatim.
const technicalLabels = new Set([
  'Git',
  'GitHub',
  'GITHUB',
  'GitHub Actions',
  'GitHub CLI',
  'Ollama',
  'Google Gemini',
  'OpenAI',
  'Open-Git-Control',
  'timbornemann/Open-Git-Control',
  'branch.',
  '.mergeOptions =',
  'origin',
  '.Open-Git-Control/run.json',
  'SHA-256',
  'SHA-1',
  'MD5',
  'SSH',
  'HEAD',
  'README',
  'MCP',
  'IP',
  'URL',
  'LFS',
  'ci.yml',
  'AIza...',
  'sk-...',
  'gemini-2.0-flash',
  'gpt-4.1-mini',
  'llama3.1:8b',
  'CRLF',
  'LF',
]);
const textAttributes = new Set([
  'alt',
  'title',
  'placeholder',
  'aria-label',
  'aria-description',
  'aria-valuetext',
  'aria-placeholder',
  'aria-roledescription',
  'aria-braillelabel',
  'aria-brailleroledescription',
]);
const textProperties = new Set([
  'alt',
  'title',
  'placeholder',
  'textContent',
  'innerText',
  'ariaLabel',
  'ariaDescription',
  'ariaValueText',
  'ariaPlaceholder',
  'ariaRoleDescription',
  'ariaBrailleLabel',
  'ariaBrailleRoleDescription',
]);
const visibleAttributes = new Set([
  ...textAttributes,
  ...textProperties,
  'label',
  'confirmLabel',
  'cancelLabel',
  'backLabel',
  'emptyText',
  'helpText',
  'headings',
  'caption',
  'loadingText',
]);

function visibleLiterals(node) {
  if (!node) return [];
  if (ts.isStringLiteralLike(node) || ts.isJsxText(node)) return [node];
  if (ts.isParenthesizedExpression(node) || ts.isJsxExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node))
    return visibleLiterals(node.expression);
  if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap(visibleLiterals);
  if (ts.isTemplateExpression(node)) return [node.head, ...node.templateSpans.flatMap((span) => [...visibleLiterals(span.expression), span.literal])];
  if (ts.isConditionalExpression(node)) return [...visibleLiterals(node.whenTrue), ...visibleLiterals(node.whenFalse)];
  if (ts.isBinaryExpression(node)) {
    if (node.operatorToken.kind === ts.SyntaxKind.PlusToken) return [...visibleLiterals(node.left), ...visibleLiterals(node.right)];
    if ([ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind))
      return visibleLiterals(node.right);
  }
  return [];
}

function checkVisibleText(node, report) {
  let value;
  let secondaryValue;
  if (ts.isJsxText(node)) value = node;
  else if (ts.isJsxAttribute(node) && visibleAttributes.has(node.name.getText())) value = node.initializer;
  else if (ts.isJsxExpression(node) && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) value = node.expression;
  else if (
    ts.isBinaryExpression(node) &&
    node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
    ts.isPropertyAccessExpression(node.left) &&
    textProperties.has(node.left.name.text)
  )
    value = node.right;
  else if (ts.isPropertyAssignment(node) && ts.isObjectLiteralExpression(node.parent) && ts.isCallExpression(node.parent.parent)) {
    const call = node.parent.parent;
    const name = ts.isIdentifier(call.expression) ? call.expression.text : ts.isPropertyAccessExpression(call.expression) ? call.expression.name.text : '';
    if (
      ['setToast', 'setConfirmDialog', 'setInputDialog'].includes(name) &&
      ['msg', 'message', 'title', 'placeholder', 'confirmLabel', 'cancelLabel'].includes(node.name.text)
    )
      value = node.initializer;
  } else if (ts.isCallExpression(node)) {
    const name = ts.isIdentifier(node.expression) ? node.expression.text : ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text : '';
    if (name === 'setAttribute' && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0]) && textAttributes.has(node.arguments[0].text))
      value = node.arguments[1];
    if (['setError', 'showToast', 'onToast', 'onError'].includes(name)) value = node.arguments[0];
    if (name === 'buildStashPushArgs') value = node.arguments[0];
    // The workflow accepts success and progress text. The low-level Git client takes command arguments.
    if (name === 'runGitCommand' && ts.isPropertyAccessExpression(node.expression) && ['state', 'workflow'].includes(node.expression.expression.getText())) {
      value = node.arguments[1];
      secondaryValue = node.arguments[2];
    }
  } else if (ts.isNewExpression(node) && node.expression.getText() === 'Error') {
    const argument = node.arguments?.[0];
    if (argument && ts.isBinaryExpression(argument) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(argument.operatorToken.kind))
      value = argument.right;
  }

  for (const literal of [value, secondaryValue].flatMap(visibleLiterals)) {
    let text = literal.text;
    if ((ts.isJsxText(literal) || ts.isJsxAttribute(literal.parent)) && /&(?:#\d+|#x[0-9a-f]+|[a-z]+);/i.test(text)) {
      // JSX decodes entities in text and quoted attributes before displaying them.
      text = require('jsdom').JSDOM.fragment(text.replaceAll('<', '&lt;')).textContent;
    }
    const label = text.trim().replace(/\s+/g, ' ');
    if (!/\p{L}/u.test(label) || technicalLabels.has(label)) continue;
    if (/^(?:https?:\/\/\S+|[^@\s]+@[^@\s]+\.\w+)$/.test(label)) continue;
    report(literal, 'Move the visible text to a language catalog: ' + label);
  }
}

function requiredVariables(value, names = new Set()) {
  if (typeof value === 'string') {
    for (const match of value.matchAll(/\{([a-zA-Z0-9_.-]+)\}/g)) names.add(match[1]);
  } else if (value?.$plural) {
    names.add(value.$plural);
    for (const [form, text] of Object.entries(value)) if (form !== '$plural') requiredVariables(text, names);
  }
  return names;
}

function literalKeys(node) {
  if (!node) return [];
  if (ts.isStringLiteralLike(node)) return [node];
  if (ts.isConditionalExpression(node)) return [...literalKeys(node.whenTrue), ...literalKeys(node.whenFalse)];
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) return literalKeys(node.expression);
  return [];
}

const isLanguageSelection = (value) =>
  /(?:lang|language|locale)$/i.test(ts.isPropertyAccessExpression(value) ? value.name.text : ts.isIdentifier(value) ? value.text : '');

function checksLanguage(node, languages) {
  if (ts.isParenthesizedExpression(node)) return checksLanguage(node.expression, languages);
  const isLanguage = (value) => value && ts.isStringLiteralLike(value) && languages.includes(value.text);
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'startsWith')
    return isLanguageSelection(node.expression.expression) && isLanguage(node.arguments[0]);
  if (
    !ts.isBinaryExpression(node) ||
    ![
      ts.SyntaxKind.EqualsEqualsToken,
      ts.SyntaxKind.EqualsEqualsEqualsToken,
      ts.SyntaxKind.ExclamationEqualsToken,
      ts.SyntaxKind.ExclamationEqualsEqualsToken,
    ].includes(node.operatorToken.kind)
  )
    return false;
  return (isLanguage(node.left) && isLanguageSelection(node.right)) || (isLanguage(node.right) && isLanguageSelection(node.left));
}

// Computed keys are exercised by their feature tests. Report literal key typos
// at the caller, including translations forwarded through hooks and IPC helpers.
function checkMessageKeys(root, domains, languages) {
  const catalog = { ...domains.common, ui: domains.ui, native: domains.native, utils: domains.utils };
  const isCopy = (literal) =>
    /\p{L}/u.test(literal.text) && !languages.includes(literal.text) && !/^[a-z]{2,3}-(?:[A-Z]{2}|[A-Z][a-z]{3})(?:-[A-Z]{2})?$/.test(literal.text);
  function returnsCopy(statement) {
    const last = ts.isBlock(statement) ? statement.statements.at(-1) : statement;
    return last && ts.isReturnStatement(last) && visibleLiterals(last.expression).some(isCopy);
  }
  const issues = [];
  function inspect(file) {
    const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    function report(node, message) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart());
      issues.push(path.relative(root, file) + ':' + (line + 1) + ': ' + message);
    }
    function checkKey(node, key, args, catalogs = catalog) {
      const value = key.split('.').reduce((group, part) => (group && Object.hasOwn(group, part) ? group[part] : undefined), catalogs);
      if (typeof value !== 'string' && !value?.$plural) return report(node, 'Unknown translation key ' + key);
      if (args && !(ts.isObjectLiteralExpression(args) && args.properties.every((p) => p.name && !ts.isComputedPropertyName(p.name)))) return;
      const supplied = new Set(args?.properties.map((p) => p.name.text));
      const expected = requiredVariables(value);
      for (const variable of expected) if (!supplied.has(variable)) report(node, key + ' needs {' + variable + '}');
      for (const variable of supplied) if (!expected.has(variable)) report(node, key + ' has unused {' + variable + '}');
    }
    function visit(node) {
      // Language selection belongs in the registry. Catch text pairs even when
      // they are assigned to a variable before reaching a visible UI element.
      if (
        ts.isConditionalExpression(node) &&
        checksLanguage(node.condition, languages) &&
        [node.whenTrue, node.whenFalse].some((branch) => visibleLiterals(branch).some(isCopy))
      ) {
        report(node, 'Move the inline language choice to a language catalog.');
      }
      if (
        ts.isIfStatement(node) &&
        checksLanguage(node.expression, languages) &&
        (returnsCopy(node.thenStatement) || (node.elseStatement && returnsCopy(node.elseStatement)))
      )
        report(node, 'Move the inline language choice to a language catalog.');
      if (
        ts.isCaseClause(node) &&
        ts.isStringLiteralLike(node.expression) &&
        languages.includes(node.expression.text) &&
        isLanguageSelection(node.parent.parent.expression) &&
        node.statements.some(returnsCopy)
      )
        report(node, 'Move the inline language choice to a language catalog.');
      if (ts.isObjectLiteralExpression(node)) {
        const translatedFields = node.properties.filter(
          (field) => ts.isPropertyAssignment(field) && languages.includes(field.name.text) && visibleLiterals(field.initializer).some(isCopy),
        );
        if (translatedFields.length > 1) report(node, 'Move the inline language map to a language catalog.');
      }
      if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText() === 'RichMessage') {
        const prop = (name) => node.attributes.properties.find((attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText() === name)?.initializer;
        const key = prop('messageKey');
        if (key && ts.isStringLiteralLike(key)) checkKey(node, key.text, prop('values')?.expression);
      }
      checkVisibleText(node, report);
      if (ts.isCallExpression(node) || (ts.isNewExpression(node) && node.arguments)) {
        const name = ts.isIdentifier(node.expression) ? node.expression.text : ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text : '';
        const keyIndex = ['nativeText', 'utilityText', 'translateFromCatalog', 'expectedUiText'].includes(name) ? 1 : 0;
        const keyArg = node.arguments[keyIndex];
        if (name === 'catalogMessageAliases' && node.arguments[0] && ts.isObjectLiteralExpression(node.arguments[0])) {
          for (const field of node.arguments[0].properties) {
            if (!ts.isPropertyAssignment(field) || !ts.isStringLiteralLike(field.name)) continue;
            checkKey(field.name, field.name.text);
            for (const target of literalKeys(field.initializer)) checkKey(target, target.text);
          }
        }
        if (name === 'lessonText') {
          for (const section of literalKeys(node.arguments[0]))
            for (const entry of literalKeys(node.arguments[1])) checkKey(entry, 'tutorial.' + section.text + '.' + entry.text, node.arguments[2], domains);
        }
        if (name === 'practiceText' || name === 'tutorialUiText') {
          const practice = name === 'practiceText';
          for (const entry of literalKeys(node.arguments[practice ? 0 : 1]))
            checkKey(entry, (practice ? 'practice.messages.' : 'tutorial.interface.') + entry.text, node.arguments[2], domains);
        }
        if (name === 'tr' && node.arguments.length === 2) report(node, 'Use a catalog key for this text pair.');
        if (
          [
            't',
            'translateFromCatalog',
            'nativeText',
            'nativeMessage',
            'expectedUiText',
            'createMessageError',
            'UtilityError',
            'utilityText',
            'NativeMessageError',
          ].includes(name)
        ) {
          const native = ['nativeText', 'nativeMessage', 'NativeMessageError'].includes(name);
          const utility = ['utilityText', 'UtilityError'].includes(name);
          const tutorialUi = name === 'expectedUiText' && node.arguments[0]?.text === 'ui';
          for (const literal of literalKeys(keyArg)) {
            const key = (native ? 'native.' : utility ? 'utils.' : tutorialUi ? 'ui.' : '') + literal.text;
            checkKey(literal, key, node.arguments[keyIndex + 1]);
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
