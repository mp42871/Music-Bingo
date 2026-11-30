import { registerSW } from 'virtual:pwa-register';
import { reloadNeedsAsking, useUpdate } from './updateStore';

/**
 * Keep every device on the newest version: check for one every minute; switch at once on player pages,
 * the players' screen and setup pages; on the DJ console show an "Update ready" button instead.
 */
export function startUpdates() {
  const update = registerSW({
    immediate: true,
    onNeedRefresh() {
      const apply = () => void update(true);
      if (reloadNeedsAsking(window.location.hash)) useUpdate.setState({ ready: true, apply });
      else apply();
    },
    onRegisteredSW(_url, reg) {
      if (reg) setInterval(() => { if (navigator.onLine) void reg.update().catch(() => {}); }, 60_000);
    },
  });
}
