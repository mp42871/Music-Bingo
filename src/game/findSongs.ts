import type { MusicFrom } from '../app/musicFrom';
import { songKey } from '../core/io';
import { builtinSongs, youtubeWords } from '../core/lists/builtin';
import { presetQueries, presetSize, type Preset } from '../core/presets';
import { shuffle } from '../core/rng';
import type { Song } from '../core/types';
import type { SpotifyApi } from '../spotify/api';
import { collect } from '../spotify/collect';
import { collectCurated, parseCurated } from '../spotify/curated';
import { youtubeFind } from '../youtube/categories';

export const ARTIST_NEEDS = 'Artist and keyword requests need Spotify or YouTube — pick a category instead.';

export interface FindDeps { spotify: Pick<SpotifyApi, 'searchTracks'>; youtubeKey: string; clean: boolean }

export type SongRequest = { kind: 'artist'; name: string } | { kind: 'text'; text: string };

/** Keeps songs not in `seen` (by id or artist and title), adding the ones kept. */
function fresh(songs: Song[], seen: Set<string>, want: number): Song[] {
  const out: Song[] = [];
  for (const s of songs) {
    if (out.length >= want) break;
    const k = songKey(s);
    if (seen.has(s.id) || seen.has(k)) continue;
    seen.add(s.id); seen.add(k);
    out.push(s);
  }
  return out;
}

/** How many songs a category can give from this source, or null when there's no fixed limit. */
export function categoryCapacity(source: MusicFrom, p: Preset, clean: boolean): number | null {
  if (source === 'yourself') return builtinSongs(p, { clean }).length;
  return source === 'spotify' ? presetSize(p) : null;
}

/** Up to `want` new songs for a category from the chosen source. */
export async function findCategorySongs(source: MusicFrom, p: Preset, want: number, seen: Set<string>, deps: FindDeps): Promise<Song[]> {
  if (source === 'yourself') return fresh(shuffle(builtinSongs(p, { clean: deps.clean }), Math.random), seen, want);
  if (source === 'youtube') return fresh(await youtubeFind(deps.youtubeKey, youtubeWords(p), want, seen), seen, want);
  return p.songs
    ? (await collectCurated(deps.spotify, shuffle(parseCurated(p.songs), Math.random), want, 0, seen, { clean: deps.clean })).songs
    : (await collect(deps.spotify, presetQueries(p), want, undefined, seen, { clean: deps.clean })).songs;
}

/** Up to `want` songs for an artist or typed request. Play it yourself has no search, so it asks for a category. */
export async function findRequestSongs(source: MusicFrom, req: SongRequest, want: number, deps: FindDeps): Promise<Song[]> {
  if (source === 'yourself') throw new Error(ARTIST_NEEDS);
  const name = req.kind === 'artist' ? req.name.trim() : '';
  if (source === 'youtube') return youtubeFind(deps.youtubeKey, req.kind === 'artist' ? `${name} greatest hits` : req.text.trim(), want, new Set());
  const query = req.kind === 'artist' ? `artist:"${name.replace(/"/g, '')}"` : req.text.trim();
  return (await collect(deps.spotify, [query], want, undefined, new Set(), { clean: deps.clean })).songs;
}
