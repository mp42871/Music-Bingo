import { create } from 'zustand';
import { getSetting, setSetting } from '../db/repo';

/** Where Quick game, Instant playlist and Quick categories get their songs. */
export type MusicFrom = 'spotify' | 'youtube' | 'yourself';

export const MUSIC_FROM_LABEL: Record<MusicFrom, string> = { spotify: 'Spotify', youtube: 'YouTube', yourself: 'Play it yourself' };

/** The sources this host has, in fallback order: Spotify, then YouTube (own key), then Play it yourself (always). */
export function availableSources(s: { spotify: boolean; youtube: boolean }): MusicFrom[] {
  return [...(s.spotify ? ['spotify' as const] : []), ...(s.youtube ? ['youtube' as const] : []), 'yourself'];
}

/** The remembered source if this host still has it, otherwise the first one available. */
export function resolveSource(saved: MusicFrom | '', avail: MusicFrom[]): MusicFrom {
  return saved && avail.includes(saved) ? saved : avail[0] ?? 'yourself';
}

/** The host's last choice (setting `musicFrom`, so it's in backups). */
export const useMusicFrom = create<{ saved: MusicFrom | ''; set(m: MusicFrom): Promise<void> }>((set) => ({
  saved: '',
  async set(m) { set({ saved: m }); await setSetting('musicFrom', m); },
}));

export async function loadMusicFrom() { useMusicFrom.setState({ saved: await getSetting<MusicFrom | ''>('musicFrom', '') }); }
