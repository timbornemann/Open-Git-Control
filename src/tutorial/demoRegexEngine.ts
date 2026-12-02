import type { AppLanguage } from '@/shared/languages';
import { practiceText } from './practiceText';
import type { IpcResult } from '@/types/ipc';
export type DemoRegexRequest = { language?: AppLanguage; pattern: string; records: readonly (readonly string[])[]; limit: number };
const unsupported = (language?: AppLanguage) => practiceText('thisPatternIsNotSupportedInPractice', language);
class InvalidRegexError extends Error {}

// Git's newline-aware operators use LF boundaries, keeping CR as file content.
const lineOperators = new Map([
  ['^', '(?:^|(?<=\\n))'],
  ['$', '(?=\\n|(?![\\s\\S]))'],
  ['.', '[^\\n]'],
]);

/** Portable ERE examples only; never silently give JS-only constructs Git meaning. */
function compilePattern(pattern: string, language?: AppLanguage) {
  if (!pattern || pattern.length > 1_000) throw new Error(unsupported(language));
  let characterClass = -1,
    groups = 0;
  const expression: string[] = [];
  for (let i = 0; i < pattern.length; i++) {
    const character = pattern[i];
    const insideClass = characterClass !== -1;
    if (character === '\\') {
      const escaped = pattern[++i];
      if (!escaped) throw new InvalidRegexError(practiceText('invalidRegularExpressionTrailingEscape', language));
      if (/[A-Za-z0-9]/.test(escaped)) throw new Error(unsupported(language));
      expression.push(character + escaped);
      continue;
    } else if (characterClass !== -1) {
      if (character === '[' && ':.='.includes(pattern[i + 1] || ' ')) throw new Error(unsupported(language));
      const first = characterClass + 1 + (pattern[characterClass + 1] === '^' ? 1 : 0);
      if (character === ']' && i > first) characterClass = -1;
    } else if (character === '[') characterClass = i;
    else if (character === '(') {
      if (pattern[i + 1] === '?') throw new Error(unsupported(language));
      groups++;
    } else if (character === ')') {
      if (!groups) throw new Error(unsupported(language));
      groups--;
    } else if (character === '?' && '*+?}'.includes(pattern[i - 1] || ' ')) throw new Error(unsupported(language));
    expression.push(insideClass ? character : lineOperators.get(character) || character);
  }
  if (characterClass !== -1 || groups) throw new InvalidRegexError(practiceText('invalidRegularExpressionUnclosedBracketOrGroup', language));
  try {
    return new RegExp(expression.join(''), 'u');
  } catch {
    throw new Error(unsupported(language));
  }
}

/** Executed in the dedicated worker; a slow pattern cannot block the renderer. */
export function matchDemoRegex(request: DemoRegexRequest): IpcResult<number[]> {
  try {
    const regex = compilePattern(request.pattern, request.language);
    const matches: number[] = [];
    for (let i = 0; i < request.records.length; i++) {
      if (request.records[i].some((line) => regex.test(line))) matches.push(i);
      if (matches.length >= request.limit) break;
    }
    return { success: true, data: matches };
  } catch (error) {
    if (error instanceof InvalidRegexError) return { success: false, code: 'INVALID_REGEX', error: error.message };
    return { success: false, error: error instanceof Error ? error.message : unsupported(request.language) };
  }
}
