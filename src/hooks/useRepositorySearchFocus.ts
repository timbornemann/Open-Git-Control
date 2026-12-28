import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { isShortcutEditableTarget, isShortcutSuppressed } from './keyboardShortcutRuntime';

const hidden = '[hidden], [inert], [aria-hidden="true"]';

export function useRepositorySearchFocus(setSearch: Dispatch<SetStateAction<string>>) {
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const input = search.current;
      if (!input || input.disabled || input.readOnly || event.defaultPrevented || event.isComposing || event.metaKey) return;
      if ((event.ctrlKey || event.altKey) && !event.getModifierState('AltGraph')) return;
      const composing = event.key === 'Dead' || event.key === 'Process';
      if (!composing && !/^\S$/u.test(event.key)) return;
      if (isShortcutEditableTarget(event.target) || isShortcutEditableTarget(document.activeElement)) return;
      if (input.closest(hidden) || isShortcutSuppressed()) return;
      if (Array.from(document.querySelectorAll('[role="menu"], .ctx-menu, .topbar-dropdown')).some((menu) => !menu.closest(hidden))) return;

      input.focus();
      if (document.activeElement !== input || composing) return;
      // Handle only the key that moved focus. The input receives subsequent typing natively.
      event.preventDefault();
      setSearch((previous) => previous + event.key);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setSearch]);

  return search;
}
