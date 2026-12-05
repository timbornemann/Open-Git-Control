import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { redactAiContext } from '../SecretScanService';

export type MessageSection = { id: string; path?: string; text: string };
const textBytes = (text: string) => Buffer.byteLength(JSON.stringify(text)) - 2;

// A PEM body can span sections. Track the old and new sides separately so a removed key cannot hide the replacement code.
function patchRedactor() {
  let inKey = 0;
  return (line: string) => {
    const side = line[0] === '+' ? 2 : line[0] === '-' ? 1 : line[0] === ' ' ? 3 : 0;
    if (side && /^.\s*-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/.test(line)) inKey |= side;
    if (inKey & side) {
      if (/^.\s*-----END (?:[A-Z0-9]+ )*PRIVATE KEY-----/.test(line)) inKey &= ~side;
      return line[0] + '[REDACTED_SECRET]';
    }
    return redactAiContext(line);
  };
}

/** Split even a single minified line, preserving UTF-8 code points and JSON escaping. */
function* splitText(text: string, limit: number): Generator<string> {
  for (let offset = 0; offset < text.length;) {
    let low = 1;
    let high = Math.min(text.length - offset, limit);
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (textBytes(text.slice(offset, offset + middle)) <= limit) low = middle;
      else high = middle - 1;
    }
    let end = offset + low;
    if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end--;
    yield text.slice(offset, end);
    offset = end;
  }
}

export async function* stagedMessageSections(lines: AsyncIterable<string>, sectionBytes: number, longNotes: string): AsyncGenerator<MessageSection> {
  if (longNotes) {
    let note = 0;
    for (const text of splitText(longNotes, sectionBytes - 80)) yield { id: 'note' + ++note, text };
  }
  let file = '';
  let redactLine = patchRedactor();
  let id = 0;
  let text = '';
  let used = 0;
  let available = 0;
  function flush(): MessageSection {
    const section = { id: 's' + ++id, path: file, text };
    text = '';
    used = 0;
    return section;
  }
  for await (const raw of lines) {
    if (raw.startsWith('diff --git ')) {
      if (file) yield flush();
      file = redactAiContext(raw.slice('diff --git '.length));
      redactLine = patchRedactor();
      available = sectionBytes - textBytes(file) - 64;
      if (available < 16) throw new NativeMessageError('autoCommit.contextBudgetExceeded');
      continue;
    }
    if (!file) throw new NativeMessageError('autoCommit.generationFailed');
    const line = redactLine(raw) + '\n';
    const size = textBytes(line);
    if (used && (used + size > available || raw.startsWith('@@ '))) yield flush();
    if (size <= available) {
      text += line;
      used += size;
    } else {
      for (const part of splitText(line, available)) {
        if (used) yield flush();
        text = part;
        used = textBytes(part);
      }
    }
  }
  if (file) yield flush();
}
