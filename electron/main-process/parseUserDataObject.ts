import { visit } from 'jsonc-parser';

// Compare the decimal values present in both files. JSON.stringify may change
// notation (1.0 becomes 1) or value (a 64-bit account ID can be rounded).
function normalizedDecimal(literal: string): string {
  const [mantissa, exponent = '0'] = literal.split(/[eE]/);
  const [integer, fraction = ''] = mantissa.split('.');
  const digits = (integer + fraction).replace(/^(-?)0+/, '$1');
  if (!digits || digits === '-') return digits + '0';
  let end = digits.length;
  while (digits[end - 1] === '0') end--;
  return `${digits.slice(0, end)}e${Number(exponent) - fraction.length + (digits.length - end)}`;
}

/** Reject documents that a normal JSON read/write would silently alter. */
export function parseUserDataObject(source: string): Record<string, unknown> {
  const object: unknown = JSON.parse(source);
  if (object === null || typeof object !== 'object' || Array.isArray(object)) throw new TypeError('Expected a JSON object');

  const keys: Set<string>[] = [];
  visit(source, {
    onObjectBegin() {
      keys.push(new Set());
    },
    onObjectEnd() {
      keys.pop();
    },
    onObjectProperty(name) {
      const current = keys[keys.length - 1];
      if (current.has(name)) throw new SyntaxError('Duplicate JSON object key');
      current.add(name);
    },
    onLiteralValue(value: unknown, offset, length) {
      if (typeof value !== 'number') return;
      const literal = source.slice(offset, offset + length);
      const written = JSON.stringify(value);
      if (!Number.isFinite(value) || (written !== literal && normalizedDecimal(literal) !== normalizedDecimal(written))) {
        throw new RangeError('JSON number would change on save');
      }
    },
  });
  return object as Record<string, unknown>;
}
