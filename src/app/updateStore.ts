import { create } from 'zustand';

/** A newer version of the app is downloaded and ready; `apply` switches to it (reloads the page). */
export const useUpdate = create<{ ready: boolean; apply: () => void }>(() => ({ ready: false, apply: () => {} }));

/** Pages where reloading could cut off a song: offer a button there instead of reloading by ourselves. */
export const reloadNeedsAsking = (hash: string) => hash.startsWith('#/console');
