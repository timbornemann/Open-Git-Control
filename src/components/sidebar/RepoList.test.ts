// @vitest-environment jsdom

import { I18nProvider } from '@/i18n';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gitClient } from '@/services/gitClient';
import { RepoList } from './RepoList';

vi.mock('@/services/gitClient', () => ({
  gitClient: {
    isAvailable: vi.fn(),
    openRepositoryPath: vi.fn(),
  },
}));

describe('RepoList context menu', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    vi.mocked(gitClient.isAvailable).mockReset().mockReturnValue(true);
    vi.mocked(gitClient.openRepositoryPath).mockReset().mockResolvedValue({ success: true });
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it('opens a repository folder from the right-click menu without selecting it', async () => {
    await act(async () => {
      root.render(
        createElement(I18nProvider, {
          language: 'de',
          children: createElement(RepoList, {
            openRepos: ['C:/Repos/Example'],
            isRestoringRepos: false,
            repoMeta: {},
            sortBy: 'lastOpenedDesc',
            onSortChange: vi.fn(),
            activeRepo: null,
            onSwitchRepo: vi.fn(),
            onCloseRepo: vi.fn(),
            onOpenFolder: vi.fn(),
            onCloneByUrl: vi.fn(),
            onTogglePin: vi.fn(),
            collapsed: false,
            onToggleCollapsed: vi.fn(),
          }),
        }),
      );
    });

    const row = host.querySelector('.repo-list-item');
    expect(row).toBeTruthy();
    act(() => row?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 30, clientY: 40 })));

    const openFolderButton = Array.from(host.querySelectorAll('button')).find((button) => button.textContent?.includes('Ordner öffnen'));
    expect(openFolderButton).toBeTruthy();
    await act(async () => openFolderButton?.click());

    expect(gitClient.openRepositoryPath).toHaveBeenCalledWith({ action: 'open', repoPath: 'C:/Repos/Example' });
  });

  it('keeps the existing epoch display for missing metadata when the language changes', async () => {
    const props = {
      openRepos: ['legacy', 'valid', 'invalid'],
      isRestoringRepos: false,
      repoMeta: {
        valid: { pinned: false, lastOpened: Date.UTC(2026, 11, 4, 17, 15), createdAt: 0 },
        invalid: { pinned: false, lastOpened: Number.MAX_VALUE, createdAt: 0 },
      },
      sortBy: 'lastOpenedDesc' as const,
      onSortChange: vi.fn(),
      activeRepo: null,
      onSwitchRepo: vi.fn(),
      onCloseRepo: vi.fn(),
      onOpenFolder: vi.fn(),
      onCloneByUrl: vi.fn(),
      onTogglePin: vi.fn(),
      collapsed: false,
      onToggleCollapsed: vi.fn(),
    };
    for (const [language, locale] of [
      ['de', 'de-DE'],
      ['en', 'en-US'],
    ] as const) {
      await act(async () => root.render(createElement(I18nProvider, { language, children: createElement(RepoList, props) })));
      const rows = host.querySelectorAll('.repo-list-item');
      [0, props.repoMeta.valid.lastOpened].forEach((value, index) => {
        const date = new Date(value);
        const previousDate = date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' });
        const previousTime = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
        expect(rows[index].textContent).toContain(`${previousDate} ${previousTime}`);
      });
      expect(rows[2].textContent).toContain('—');
    }
  });
});
