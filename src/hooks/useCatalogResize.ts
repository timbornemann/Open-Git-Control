import { useEffect, type RefObject } from 'react';

/** Skip layout inside offscreen cards during a resize, then restore exact scroll geometry. */
export function useCatalogResize(ref: RefObject<HTMLElement>) {
  useEffect(() => {
    const catalog = ref.current;
    if (!catalog) return;

    let timer: number | undefined;
    const finish = () => {
      delete catalog.dataset.windowResizing;
      timer = undefined;
    };
    const onResize = () => {
      if (timer === undefined) catalog.dataset.windowResizing = '';
      else window.clearTimeout(timer);
      timer = window.setTimeout(finish, 150);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.clearTimeout(timer);
      finish();
    };
  }, [ref]);
}
