import type { Song } from '../core/types';
import { get, playlistVideoIds, videos, YouTubeError } from './api';

/** Most playlists one request reads (a search costs about 1% of the free daily allowance; each playlist page far less). */
const MAX_PLAYLISTS = 3;
/** Videos outside these lengths are intros, skits, full albums or mixes, not songs. */
const MIN_MS = 60_000;
const MAX_MS = 600_000;

export const NO_PLAYLIST = 'YouTube didn’t find a playlist for that — try another category or words.';

const songKey = (s: Pick<Song, 'artist' | 'title'>) => `${s.artist}|${s.title}`.toLowerCase();

/**
 * Up to `want` songs from public YouTube playlists that match `words` ("80s hits"), reading at most three playlists.
 * `seen` holds lower-cased "artist|title" keys to leave out; the songs found are added to it.
 */
export async function youtubeFind(key: string, words: string, want: number, seen: Set<string> = new Set()): Promise<Song[]> {
  const r = await get<{ items?: { id?: { playlistId?: string } }[] }>(key, 'search', { part: 'snippet', type: 'playlist', maxResults: '5', q: words });
  const lists = (r.items ?? []).map((x) => x.id?.playlistId).filter((x): x is string => !!x).slice(0, MAX_PLAYLISTS);
  const out: Song[] = [];
  for (const id of lists) {
    if (out.length >= want) break;
    const ids = await playlistVideoIds(key, id, Math.ceil(want / 50) + 1);
    for (const s of await videos(key, [...new Set(ids)])) {
      if (out.length >= want) break;
      if (s.durationMs < MIN_MS || s.durationMs > MAX_MS) continue;
      const k = songKey(s);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(s);
    }
  }
  if (!out.length) throw new YouTubeError(NO_PLAYLIST);
  return out;
}
