import { useEffect } from 'react';

/** Player pages: stop an accidental pull-down from reloading the page (phone browsers that support it). */
export function useNoPullToRefresh() {
  useEffect(() => {
    const els = [document.documentElement, document.body];
    const before = els.map((e) => e.style.overscrollBehaviorY);
    els.forEach((e) => { e.style.overscrollBehaviorY = 'contain'; });
    return () => els.forEach((e, i) => { e.style.overscrollBehaviorY = before[i]; });
  }, []);
}
