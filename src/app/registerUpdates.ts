import { registerSW } from 'virtual:pwa-register';
import { applyUpdateNow, useUpdate } from './updateStore';

const LAST_AUTO = 'mb.update.autoAt';

/**
 * Keep every device on the newest version: check for one every minute; switch at once on player pages,
 * the players' screen, setup pages and a DJ console that has just opened; otherwise show "Update now".
 */
export function startUpdates() {
  const update = registerSW({
    immediate: true,
    onNeedRefresh() {
      const apply = () => {
        try { sessionStorage.setItem(LAST_AUTO, String(Date.now())); } catch { /* private mode */ }
        void update(true);
        // A page opened with a hard refresh (Ctrl/Cmd+Shift+R) isn't run by the app's saved copy, so the
        // switch-over can't reload it by itself: reload it ourselves.
        setTimeout(() => window.location.reload(), 1500);
      };
      let last = 0;
      try { last = Number(sessionStorage.getItem(LAST_AUTO) ?? 0); } catch { /* private mode */ }
      if (applyUpdateNow({ hash: window.location.hash, msSinceOpen: performance.now(), msSinceLastAuto: Date.now() - last })) apply();
      else useUpdate.setState({ ready: true, apply });
    },
    onRegisteredSW(_url, reg) {
      if (reg) setInterval(() => { if (navigator.onLine) void reg.update().catch(() => {}); }, 60_000);
    },
  });
}
