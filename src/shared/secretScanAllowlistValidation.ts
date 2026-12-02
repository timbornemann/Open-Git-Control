import { UtilityError } from './utilityMessages';
/** Validate the existing line-based syntax without changing its matching semantics. */
export function validateSecretScanAllowlist(text: string): void {
  if (text.includes('\0')) throw new UtilityError('errors.allowlistNul');
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    const rule = line.trim();
    if (!rule || rule.startsWith('#')) continue;
    const lineNumber = index + 1;
    if (rule.startsWith('path:') && !rule.slice(5).trim()) throw new UtilityError('errors.allowlistPath', { lineNumber });
    if (!rule.startsWith('regex:')) continue;
    const pattern = rule.slice(6).trim();
    if (!pattern) throw new UtilityError('errors.allowlistRegex', { lineNumber });
    try {
      new RegExp(pattern, 'i');
    } catch {
      // Do not echo patterns: hand-written rules may contain secret literals.
      throw new UtilityError('errors.allowlistInvalidRegex', { lineNumber });
    }
  }
}
