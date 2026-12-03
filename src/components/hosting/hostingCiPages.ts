import type { HostingPage, HostingRun } from '@/types/hostingDtos';

export type RunPage = { cursor: string | null; items: HostingRun[]; retained?: boolean; missing?: Set<string> };
export type RunHistory = { pages: RunPage[]; nextCursor: string | null };

export function updateRunPage(history: RunHistory, cursor: string | null, next: HostingPage<HostingRun>, append: boolean): RunHistory {
  const { pages } = history;
  const index = pages.findIndex((page) => page.cursor === cursor);
  if (index < 0) {
    if (cursor === null || (append && history.nextCursor === cursor)) return { pages: [...pages, { cursor, items: next.items }], nextCursor: next.nextCursor };
    return history;
  }
  const result = [...pages];
  if (pages[index].retained && !append) {
    // Probe at most one page past the loaded window. A missing run can be
    // reconciled as the user loads more; polling must not traverse the whole history.
    const refreshed = new Map(next.items.map((run) => [run.id, run]));
    const items = pages[index].items.flatMap((run) => refreshed.get(run.id) ?? (next.nextCursor ? [run] : []));
    const missing = new Set(items.filter((run) => !refreshed.has(run.id)).map((run) => run.id));
    result[index] = { cursor, retained: true, items, missing };
    return { ...history, pages: result };
  }
  result[index] = { cursor, items: next.items };
  if (!next.nextCursor) return { pages: result.slice(0, index + 1), nextCursor: null };
  const following = pages[index + 1];
  const isLastLoaded = !following || following.retained;
  // New runs can push the end of a previously loaded page into its successor.
  if (pages.length > 1) {
    const knownIds = new Set([...next.items, ...(following?.items ?? [])].map((run) => run.id));
    const displaced = pages[index].items.filter((run) => !knownIds.has(run.id));
    if (displaced.length || following?.retained) {
      result[index + 1] = {
        cursor: following && !following.retained ? following.cursor : next.nextCursor,
        retained: !following || following.retained,
        missing: following?.cursor === next.nextCursor ? following.missing : undefined,
        items: [...displaced, ...(following?.items ?? [])],
      };
    }
  }
  return { pages: result, nextCursor: isLastLoaded ? next.nextCursor : history.nextCursor };
}

export function visibleRunPages(pages: RunPage[]): RunPage[] {
  const seen = new Set<string>();
  return pages.map((page) => ({
    ...page,
    items: page.items.filter((run) => {
      if (seen.has(run.id)) return false;
      seen.add(run.id);
      return true;
    }),
  }));
}
