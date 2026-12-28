import { describe, expect, it, vi } from 'vitest';
import { fetchReleaseHistory, needsReleaseHistory, updateReleaseHistory } from '../updaterReleaseHistory';
import { RELEASE_PAGE_SIZE, releasePageUrl } from '../updaterSourcePolicy';

const release = (patch: number) => ({ tag_name: 'v1.0.' + patch, draft: false, prerelease: false, body: 'Patch ' + patch });
const page = Array.from({ length: RELEASE_PAGE_SIZE }, (_, index) => release(RELEASE_PAGE_SIZE + 3 - index));
const fetchHistory = (request: Parameters<typeof fetchReleaseHistory>[3], signal = new AbortController().signal) =>
  fetchReleaseHistory('1.0.1', '1.0.' + (RELEASE_PAGE_SIZE + 3), signal, request);

describe('update release notes', () => {
  it('orders stable versions numerically, excluding installed, older and future releases', () => {
    const history = updateReleaseHistory('3.2.8', '4.0.0', [
      { version: 'v3.2.9', note: null },
      { version: '3.2.8', note: 'Installed' },
      { version: '3.2.7', note: 'Older' },
      { version: '3.2.10', note: '  Ten  ' },
      { version: '3.2.9', note: 'Nine' },
      { version: '3.2.10', note: 'Duplicate' },
      { version: '4.0.1', note: 'Future' },
      { version: '4.0.0-rc.1', note: 'Preview' },
      { version: 'other', note: 'Invalid' },
      { version: '3.3.0', note: ' ' },
    ]);
    expect(history).toEqual([
      { version: '4.0.0', notes: null },
      { version: '3.3.0', notes: null },
      { version: '3.2.10', notes: 'Ten' },
      { version: '3.2.9', notes: 'Nine' },
    ]);
  });

  it('keeps current notes when merging a sparse or older source', () => {
    const history = updateReleaseHistory('1.0.0', '1.0.2', ' Latest ', [
      { version: '1.0.1', notes: 'One' },
      { version: '1.0.2', notes: 'Outdated' },
    ]);
    expect(history).toEqual([
      { version: '1.0.2', notes: 'Latest' },
      { version: '1.0.1', notes: 'One' },
    ]);
    expect(needsReleaseHistory('1.0.0', history)).toBe(false);
    expect(needsReleaseHistory('1.0.0', history.slice(0, 1))).toBe(true);
    expect(needsReleaseHistory('0.9.9', history)).toBe(true);
    expect(needsReleaseHistory('1.0.1', updateReleaseHistory('1.0.1', '1.0.2', null))).toBe(true);
    expect(updateReleaseHistory('1.0.2', '1.0.2', 'Installed')).toEqual([]);
    expect(updateReleaseHistory('1.0.2', '1.0.1', 'Older')).toEqual([]);
  });

  it('requests successive official pages even if an older tag was published out of order', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(Response.json([release(1), ...page.slice(1)], { headers: { Link: '<https://other.example/>; rel="next"' } }))
      .mockResolvedValueOnce(Response.json([page[0], release(3), release(2), release(0)]));
    const rows = await fetchHistory(request);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenNthCalledWith(1, releasePageUrl(1), expect.objectContaining({ credentials: 'omit', redirect: 'error' }));
    expect(request).toHaveBeenNthCalledWith(2, releasePageUrl(2), expect.anything());
    const history = updateReleaseHistory('1.0.1', '1.0.' + (RELEASE_PAGE_SIZE + 3), null, rows);
    expect(history).toHaveLength(RELEASE_PAGE_SIZE + 2);
    expect(history[0].notes).toEqual(page[0].body);
    expect(history.at(-1)).toEqual({ version: '1.0.2', notes: 'Patch 2' });
  });

  it('accepts only published stable releases in range and prefers rendered HTML', async () => {
    const data = [
      null,
      {},
      { tag_name: 123 },
      release(99),
      release(1),
      { ...release(8), draft: true },
      { ...release(7), prerelease: true },
      { ...release(6), tag_name: 'v1.0.6-alpha' },
      { ...release(5), body_html: '<p>Five</p>' },
      { ...release(4), body: null },
      release(3),
    ];
    await expect(fetchHistory(async () => Response.json(data))).resolves.toEqual([
      { version: '1.0.5', notes: '<p>Five</p>' },
      { version: '1.0.4', notes: null },
      { version: '1.0.3', notes: 'Patch 3' },
    ]);
  });

  it('preserves complete pages after a rate limit and stops on a repeated page', async () => {
    for (const second of [new Response(null, { status: 403 }), Response.json(page)]) {
      const request = vi.fn().mockResolvedValueOnce(Response.json(page)).mockResolvedValueOnce(second);
      await expect(fetchHistory(request)).resolves.toHaveLength(RELEASE_PAGE_SIZE);
      expect(request).toHaveBeenCalledTimes(2);
    }
  });

  it('tolerates timeouts, malformed JSON, oversized pages and cancelled checks', async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(new Error('Timeout'))
      .mockResolvedValueOnce(new Response('invalid'))
      .mockResolvedValueOnce(Response.json(page, { headers: { 'Content-Length': '999999999' } }));
    await expect(fetchHistory(request)).resolves.toEqual([]);
    await expect(fetchHistory(request)).resolves.toEqual([]);
    await expect(fetchHistory(request)).resolves.toEqual([]);
    await expect(fetchHistory(request, AbortSignal.abort())).resolves.toEqual([]);
    expect(request).toHaveBeenCalledTimes(3);
  });
});
