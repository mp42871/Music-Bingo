import { create } from 'zustand';
import { getSetting, setSetting } from '../db/repo';

/** The host's YouTube Data API key (for importing playlists and searching). Playing videos needs no key. */
export const useYouTubeKey = create<{ key: string; set(k: string): Promise<void> }>((set) => ({
  key: '',
  async set(k) { set({ key: k.trim() }); await setSetting('youtubeKey', k.trim()); },
}));
export async function loadYouTubeKey() { useYouTubeKey.setState({ key: await getSetting('youtubeKey', '') }); }
