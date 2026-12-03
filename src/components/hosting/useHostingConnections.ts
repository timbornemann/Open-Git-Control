import { useQuery } from '@tanstack/react-query';
import { queryClient } from '@/data/queryClient';
import { hostingClient } from '@/services/hostingClient';
import { useHostingState } from './hostingState';

const attemptedRestorations = new Set<string>();
const pendingRestorations = new Map<string, Promise<unknown>>();
/** Validate saved credentials once per session; never infer authentication from a token file. */
export function useHostingConnections() {
  const revision = useHostingState((s) => s.revision);
  const setConnections = useHostingState((s) => s.setConnections);
  const session = hostingClient.sessionVersion();
  // Share the entire restoration, including its second read, when multiple views open together.
  const queryKey = ['hosting', 'application', session, 'connections', revision] as const;
  const load = useQuery(
    {
      queryKey,
      staleTime: 0,
      gcTime: 0,
      refetchOnMount: 'always',
      queryFn: async () => {
        const current = () =>
          useHostingState.getState().revision === revision &&
          hostingClient.sessionVersion() === session &&
          queryClient.getQueryCache().find({ queryKey, exact: true })?.isActive();
        const connections = await hostingClient.request('connections', undefined);
        if (!current()) return connections;
        setConnections(connections);
        const restore = connections
          .filter((c) => c.hasCredentials && !c.authenticated)
          .map((c) => {
            const pending = pendingRestorations.get(c.id);
            if (pending) return pending;
            if (attemptedRestorations.has(c.id)) return null;
            attemptedRestorations.add(c.id);
            const restoration = hostingClient.request('capabilities', { connectionId: c.id }).finally(() => pendingRestorations.delete(c.id));
            pendingRestorations.set(c.id, restoration);
            return restoration;
          })
          .filter((pending): pending is Promise<unknown> => pending !== null);
        if (restore.length) {
          await Promise.allSettled(restore);
          if (!current()) return connections;
          const validated = await hostingClient.request('connections', undefined);
          if (current()) setConnections(validated);
          return validated;
        }
        return connections;
      },
    },
    queryClient,
  );
  return { loading: load.isFetching, error: load.error && !load.isFetching ? (load.error instanceof Error ? load.error.message : String(load.error)) : null };
}
