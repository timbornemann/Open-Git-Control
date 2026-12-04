import { describe, expect, it } from 'vitest';
import { parseUserDataObject } from '../parseUserDataObject';

describe('parseUserDataObject', () => {
  it('requires a JSON object and strict JSON syntax', () => {
    for (const source of ['null', '[]', '1', '{"a":1,}', '{"a": /* comment */ 1}']) expect(() => parseUserDataObject(source)).toThrow();
  });

  it('checks decoded keys separately for each object', () => {
    expect(() => parseUserDataObject(String.raw`{"accounts":[{"id":1,"\u0069d":2}]}`)).toThrow(SyntaxError);
    expect(parseUserDataObject('{"id":1,"accounts":[{"id":2},{"id":3}]}')).toEqual({ id: 1, accounts: [{ id: 2 }, { id: 3 }] });
  });

  it('retains the ordinary semantics of JSON.parse for special property names', () => {
    const data = parseUserDataObject('{"__proto__":42,"constructor":null}');
    expect(Object.getPrototypeOf(data)).toBe(Object.prototype);
    expect(Object.hasOwn(data, '__proto__')).toBe(true);
    expect(data.__proto__).toBe(42);
  });

  it.each(['9223372036854775807', '1.1234567890123456789', '1e500', '1e-400', '-0'])('rejects a value-changing rewrite of %s', (literal) => {
    expect(() => parseUserDataObject(`{"accounts":[{"value":${literal}}]}`)).toThrow(RangeError);
  });

  it.each(['1.0', '1e0', '-0.00123000E+3', '0e-500', '9007199254740992.0', '1e-7', '0.000000000000000001'])(
    'accepts a value-preserving rewrite of %s',
    (literal) => expect(parseUserDataObject(`{"value":${literal}}`)).toEqual({ value: Number(literal) }),
  );
});
