import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import { repositoryRunStateFixture } from '@/app/state/__tests__/repositoryRunStateFixture';
import type { RepositoryRunConfigStateDto } from '@/types/repositoryRun';
import { RepositoryRunMenu } from './RepositoryRunMenu';

const createMenu = (activeRepo: string, activeRunConfig: RepositoryRunConfigStateDto) =>
  createElement(RepositoryRunMenu, {
    activeRepo,
    repositoryRun: repositoryRunStateFixture({ activeRunConfig }),
    open: true,
    setOpen: vi.fn(),
    onOpenSettings: vi.fn(),
  });

describe('RepositoryRunMenu', () => {
  it('explains missing programs while leaving start available for a fresh prerequisite check', () => {
    const config = {
      config: { actions: { run: { steps: [{ label: 'Tests', parser: 'none', linux: { shell: 'bash', command: 'pytest' } }] } } },
      availableActions: { run: true },
      prerequisites: { platform: 'linux', checkedAt: 1, checks: [{ program: 'pytest', shell: 'bash', state: 'missing' }] },
    } as unknown as RepositoryRunConfigStateDto;
    const html = renderToStaticMarkup(
      createElement(I18nProvider, {
        language: 'en',
        children: createMenu('/project', config),
      }),
    );
    expect(html).toContain('Missing: pytest · recheck on start');
    expect(html).toContain('Run default command');
  });
  it('stays renderable when an older cache entry lacks derived actions', () => {
    const malformed = { version: 1, actions: {} } as unknown as RepositoryRunConfigStateDto;
    const menu = createMenu('C:/repos/a', malformed);
    const html = renderToStaticMarkup(createElement(I18nProvider, { language: 'en', children: menu }));
    expect(html).toContain('Run configuration');
    expect(html).toContain('Open run actions');
    const german = renderToStaticMarkup(createElement(I18nProvider, { language: 'de', children: menu }));
    for (const label of ['Ausführen', 'Testen', 'Formatieren', 'Start', 'Bauen']) expect(german).toContain('>' + label + '</span>');
  });
});
