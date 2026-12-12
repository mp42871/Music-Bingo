import { create } from 'zustand';

/** A newer version of the app is downloaded and ready; `apply` switches to it (reloads the page). */
export const useUpdate = create<{ ready: boolean; apply: () => void }>(() => ({ ready: false, apply: () => {} }));

/** Pages where reloading could cut off a song: offer a button there instead of reloading by ourselves. */
export const reloadNeedsAsking = (hash: string) => hash.startsWith('#/console');

/** A page that has only just opened (or was refreshed) can't be playing anything yet. */
export const JUST_OPENED_MS = 15_000;

/**
 * Switch to the new version now, or show the "Update now" button? Now on player pages and setup pages,
 * and on the DJ console right after it opens; later on the console we ask, so a song is never cut off.
 * Never twice within a minute (a safety net against reload loops).
 */
export function applyUpdateNow(o: { hash: string; msSinceOpen: number; msSinceLastAuto: number }): boolean {
  if (o.msSinceLastAuto < 60_000) return false;
  return !reloadNeedsAsking(o.hash) || o.msSinceOpen < JUST_OPENED_MS;
}
