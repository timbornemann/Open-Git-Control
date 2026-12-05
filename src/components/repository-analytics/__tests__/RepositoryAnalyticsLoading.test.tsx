// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import type { RepositoryAnalyticsSnapshot } from '@/shared/ipc/repositoryAnalytics';
import { analyticsReport as report } from './analyticsFixtures';
import { host, root, listeners, mocks, render, click, deferred } from './repositoryAnalyticsViewFixture';

describe('repository analytics loading and restoration', () => {
  it('distinguishes restoring a repository from having no selected repository', async () => {
    await render(null, false, 0, 'en', true);
    expect(host.querySelector('.analytics-skeleton')).toBeTruthy();
    await render(null);
    expect(host.querySelector('.analytics-skeleton')).toBeNull();
    expect(host.textContent).toContain('Open a local repository');
    expect(mocks.cache).not.toHaveBeenCalled();
  });
  it('can pause and resume the first analysis from its empty state', async () => {
    mocks.cache.mockResolvedValue({ success: true, data: null });
    await render();
    await click('Cancel');
    expect(host.querySelector('.analytics-skeleton')).toBeNull();
    expect(host.querySelector('.analytics-content')?.textContent).toContain('Analysis paused.');
    mocks.refresh.mockResolvedValueOnce({ success: true, data: report() });
    await act(async () => host.querySelector<HTMLButtonElement>('.analytics-content button')!.click());
    expect(host.querySelector('.analytics-metrics dd')?.textContent).toBe('3');
  });
  it('shares an in-flight preload and shows its saved report before a live analysis can start', async () => {
    const disk = deferred<{ success: true; data: RepositoryAnalyticsSnapshot }>();
    mocks.cache.mockReturnValueOnce(disk.promise);
    const { readSavedAnalyticsSnapshot } = await import('../analyticsWorkspaceState');
    const preload = readSavedAnalyticsSnapshot('C:/repo');
    await render('C:/repo', true);
    expect(mocks.cache).toHaveBeenCalledTimes(1);
    expect(mocks.refresh).not.toHaveBeenCalled();
    await act(async () => {
      disk.resolve({ success: true, data: report() });
      await preload;
    });
    expect(host.querySelector('.analytics-metrics dd')?.textContent).toBe('3');
    await act(async () => root.render(null));
    await render('C:/repo', true);
    expect(host.querySelector('.analytics-skeleton')).toBeNull();
    expect(host.querySelector('.analytics-metrics dd')?.textContent).toBe('3');
    expect(mocks.cache).toHaveBeenCalledTimes(1);
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
  it('shows placeholders in all seven sections on first load, then a completed zero where the report is empty', async () => {
    mocks.cache.mockResolvedValue({ success: true, data: null });
    const live = deferred<{ success: true; data: RepositoryAnalyticsSnapshot }>();
    mocks.refresh.mockReturnValueOnce(live.promise);
    await render();
    for (const button of host.querySelectorAll<HTMLButtonElement>('.analytics-sidebar-nav button')) {
      await act(async () => button.click());
      expect(host.querySelector('.analytics-content [role="status"][aria-busy="true"]')).toBeTruthy();
      expect(host.querySelector('.analytics-metrics dd')).toBeNull();
    }
    await click('Overview');
    await act(async () => live.resolve({ success: true, data: report('C:/repo', 0) }));
    expect(host.querySelector('.analytics-skeleton')).toBeNull();
    expect(host.querySelector('.analytics-metrics dd')?.textContent).toBe('0');
    await click('Release comparison');
    expect(host.querySelector('.analytics-comparison-placeholder .analytics-empty')).toBeTruthy();
    expect(host.querySelector('.analytics-skeleton')).toBeNull();
  });
  it('stops showing first-load placeholders after an error and retries from the view', async () => {
    mocks.cache.mockResolvedValue({ success: true, data: null });
    mocks.refresh.mockResolvedValueOnce({ success: false, error: 'I/O error' });
    await render();
    expect(host.querySelector('.analytics-skeleton')).toBeNull();
    expect(host.querySelector('.analytics-content')?.textContent).toContain('Retry');
    mocks.refresh.mockResolvedValueOnce({ success: true, data: report() });
    await act(async () => host.querySelector<HTMLButtonElement>('.analytics-content button')!.click());
    expect(host.querySelector('.analytics-metrics dd')?.textContent).toBe('3');
  });
  it('shows a loading skeleton during the first disk read and keeps richer saved sections if progress arrives first', async () => {
    const disk = deferred<{ success: true; data: RepositoryAnalyticsSnapshot }>();
    mocks.cache.mockReturnValueOnce(disk.promise);
    await render();
    expect(host.querySelector('.analytics-skeleton[aria-busy="true"]')).toBeTruthy();
    expect(host.querySelector('.analytics-metrics')).toBeNull();
    const saved = report();
    const partial = { ...saved, complete: false, sections: ['history', 'comparison'] as RepositoryAnalyticsSnapshot['sections'] };
    const requestId = mocks.refresh.mock.calls[0][0].readRequest.requestId;
    await act(async () => listeners[0]({ repoPath: saved.repoPath, requestId, phase: 'aggregation', completed: 3, total: 3, snapshot: partial }));
    await act(async () => disk.resolve({ success: true, data: saved }));
    expect(host.querySelectorAll('.analytics-metrics dd')[5].textContent).toBe('1');
    expect(host.querySelector('.analytics-language-item')).toBeTruthy();
    expect(host.querySelector('.analytics-skeleton')).toBeNull();
  });
  it('shows the previous filter immediately when returning to it while new reads are pending', async () => {
    mocks.cache.mockImplementation(({ filters }) =>
      Promise.resolve({ success: true, data: { ...report('C:/repo', filters.scope === 'all' ? 3 : 1), filters } }),
    );
    await render();
    const scope = host.querySelector<HTMLSelectElement>('.analytics-filters select')!;
    const select = (value: string) =>
      act(async () => {
        scope.value = value;
        scope.dispatchEvent(new Event('change', { bubbles: true }));
      });
    await select('HEAD');
    expect(host.querySelector('.analytics-metrics dd')?.textContent).toBe('1');
    mocks.cache.mockImplementation(() => new Promise(() => {}));
    await select('all');
    expect(host.querySelector('.analytics-metrics dd')?.textContent).toBe('3');
  });
});
