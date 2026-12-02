import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { I18nProvider } from '@/i18n';
import { GitTransferProgressPanel } from './GitTransferProgressPanel';

it.each([
  ['de', '50\u00a0% | 1.234/2.468'],
  ['en', '50% | 1,234/2,468'],
] as const)('formats the percent and object counts in the %s transfer panel', (language, expected) => {
  const raw = 'Receiving objects: 50% (1234/2468)';
  const markup = renderToStaticMarkup(
    createElement(I18nProvider, {
      language,
      children: createElement(GitTransferProgressPanel, { lines: [raw], isRunning: true, emptyText: '' }),
    }),
  );
  expect(markup).toContain(expected);
  expect(markup).toContain('style="width:50%"');
  expect(markup).toContain(raw);
});
