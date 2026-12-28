import { useCallback, useEffect, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { LocalRepositoryContextMenu, type LocalRepositoryMenuState } from '@/components/local-repositories/LocalRepositoryContextMenu';
import { useGitStore, useUIStore } from '@/contexts/AppStateContext';
import { useCachedRepoOrigins } from '@/hooks/useRepoOrigins';

type OpenRepository = (path: string, view?: () => void) => void;
type Target = LocalRepositoryMenuState & { trigger: HTMLElement };

export function useSidebarRepositoryMenu(openRepository: OpenRepository, isVisible: (path: string) => boolean) {
  const [target, setTarget] = useState<Target | null>(null);
  const visible = target && isVisible(target.path);
  useEffect(() => {
    if (target && !visible) setTarget(null);
  }, [target, visible]);

  const close = useCallback(() => {
    setTarget(null);
    if (target?.trigger.isConnected) target.trigger.focus({ preventScroll: true });
  }, [target]);

  const open = (event: MouseEvent<HTMLElement>, path: string) => {
    event.preventDefault();
    event.stopPropagation();
    setTarget({ path, trigger: event.currentTarget, x: event.clientX, y: event.clientY });
  };
  const keyboard = (event: KeyboardEvent<HTMLElement>, path: string) => {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    setTarget({ path, trigger: event.currentTarget, x: rect.right, y: rect.bottom });
  };
  return {
    open,
    keyboard,
    path: target?.path,
    menu: target && visible ? <SidebarRepositoryMenu target={target} openRepository={openRepository} onClose={close} /> : null,
  };
}

function SidebarRepositoryMenu({ target, openRepository, onClose }: { target: Target; openRepository: OpenRepository; onClose: () => void }) {
  const pinned = useGitStore((state) => Boolean(state.repoMeta[target.path]?.pinned));
  const togglePin = useGitStore((state) => state.onToggleRepoPin);
  const ui = useUIStore((state) => state);
  const origins = useCachedRepoOrigins([target.path]);
  return (
    <LocalRepositoryContextMenu
      variant="sidebar"
      menu={target}
      origin={origins[target.path]}
      pinned={pinned}
      onClose={onClose}
      onTogglePin={togglePin}
      onOpenRepoTab={openRepository}
      onOpenRepositoryAnalytics={ui.onOpenRepositoryAnalytics && ((path) => openRepository(path, ui.onOpenRepositoryAnalytics))}
      onOpenRunConfig={(path) => openRepository(path, ui.onOpenRunConfig)}
      onOpenRemoteConfig={(path) => openRepository(path, ui.onOpenRemoteConfig)}
      onOpenSecretScanAllowlist={(path) => openRepository(path, ui.onOpenSecretScanAllowlist)}
    />
  );
}
