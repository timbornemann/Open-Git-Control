import type { UpdateInfo } from 'electron-updater';
import type { UpdateReleaseDto, UpdaterStatusDto } from '../../src/types/appDtos';
import source from '../../src/shared/updateSource.json';
import { RELEASE_PAGE_SIZE, releasePageUrl, VERSION_PATTERN } from './updaterSourcePolicy';

function stableVersion(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 65) return null;
  const version = value.replace(/^v/, '');
  return VERSION_PATTERN.test(version) && version.split('.').every((part) => Number.isSafeInteger(Number(part))) ? version : null;
}

function compare(a: string, b: string): number {
  const [major, minor, patch] = a.split('.').map(Number);
  const [otherMajor, otherMinor, otherPatch] = b.split('.').map(Number);
  return major - otherMajor || minor - otherMinor || patch - otherPatch;
}

/** Keep the available version first, including when only earlier releases have notes. */
export function updateReleaseHistory(
  current: string,
  available: string,
  notes: UpdateInfo['releaseNotes'],
  previous: UpdateReleaseDto[] = [],
): UpdateReleaseDto[] {
  const installed = stableVersion(current);
  const target = stableVersion(available);
  if (!target || !installed || compare(target, installed) <= 0) return [];
  const history = new Map<string, string | null>([[target, null]]);
  const add = (value: unknown, body: unknown) => {
    const version = stableVersion(value);
    if (!version || compare(version, installed) <= 0 || compare(version, target) > 0 || history.get(version)) return;
    history.set(version, typeof body === 'string' ? body.trim() || null : null);
  };
  if (typeof notes === 'string') add(target, notes);
  else if (Array.isArray(notes)) for (const entry of notes) add(entry?.version, entry?.note);
  for (const entry of previous) add(entry.version, entry.notes);
  return [...history].sort(([a], [b]) => compare(b, a)).map(([version, notes]) => ({ version, notes }));
}

export function releaseNotesPatch(status: UpdaterStatusDto, info: UpdateInfo) {
  const availableVersion = info.version || status.availableVersion;
  const previous = availableVersion === status.availableVersion ? status.releaseHistory : [];
  const releaseHistory = updateReleaseHistory(status.currentVersion, availableVersion ?? '', info.releaseNotes, previous);
  return { availableVersion, releaseNotes: releaseHistory[0]?.notes ?? null, releaseHistory };
}

/** Only a continuous range within one minor version proves that the feed is complete. */
export function needsReleaseHistory(current: string, history: UpdateReleaseDto[]): boolean {
  if (!history.length) return false;
  const [major, minor, patch] = current.replace(/^v/, '').split('.').map(Number);
  return history.some(({ version, notes }, index) => !notes || version !== `${major}.${minor}.${patch + history.length - index}`);
}

// Release responses also contain the complete asset list. Limit decoded bytes
// even on chunked responses and keep the updater independent of this request.
async function readPage(response: Response, budget: { remaining: number }): Promise<unknown[]> {
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > budget.remaining) {
    void response.body?.cancel().catch(() => undefined);
    return [];
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      budget.remaining -= value.byteLength;
      if (budget.remaining < 0) return [];
      chunks.push(value);
    }
  } finally {
    void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  const data: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  return Array.isArray(data) ? data : [];
}

/** The GitHub Atom feed covers only recent releases. Supplement it with public
 * release descriptions, never accepting download URLs or update versions here. */
export async function fetchReleaseHistory(
  current: string,
  available: string,
  cancellation: AbortSignal,
  request: (url: string, init: RequestInit) => Promise<Response>,
): Promise<UpdateReleaseDto[]> {
  const entries: UpdateReleaseDto[] = [];
  const installed = stableVersion(current);
  const target = stableVersion(available);
  if (!installed || !target || compare(target, installed) <= 0) return [];
  const budget = { remaining: 16 * 1024 * 1024 };
  const signal = AbortSignal.any([cancellation, AbortSignal.timeout(12_000)]);
  const seenTags = new Set<string>();
  try {
    for (let page = 1; ; page++) {
      signal.throwIfAborted();
      const response = await request(releasePageUrl(page), {
        signal,
        credentials: 'omit',
        redirect: 'error',
        headers: { Accept: 'application/vnd.github.html+json', 'User-Agent': source.productName },
      });
      const releases = await readPage(response, budget);
      signal.throwIfAborted();
      const previousSize = seenTags.size;
      for (const item of releases) {
        if (!item || typeof item !== 'object' || !('tag_name' in item)) continue;
        if (typeof item.tag_name !== 'string' || seenTags.has(item.tag_name)) continue;
        seenTags.add(item.tag_name);
        const row = item as Record<string, unknown>;
        if (row.draft !== false || row.prerelease !== false) continue;
        const version = stableVersion(row.tag_name);
        if (!version) continue;
        if (compare(version, installed) <= 0 || compare(version, target) > 0) continue;
        const body = row.body_html ?? row.body;
        entries.push({ version, notes: typeof body === 'string' ? body.trim() || null : null });
      }
      // Publication order can differ from version order, e.g. after a backport.
      if (releases.length < RELEASE_PAGE_SIZE || seenTags.size === previousSize) break;
    }
  } catch {
    // Keep the feed and any complete pages on timeouts, offline checks or rate limits.
  }
  return entries;
}
